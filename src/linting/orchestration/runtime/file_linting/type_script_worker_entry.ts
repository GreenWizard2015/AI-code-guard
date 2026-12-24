import { TYPESCRIPT_CACHE_OWNER, TYPESCRIPT_JSX_SOURCE_KIND } from "src/constants";
import type { NodeWorkerRuntimeAdapterProtocol } from "src/contracts/protocols/lint_runtime_protocols";
import { MathAdapter } from "src/core/math_adapter";
import { NodeWorkerRuntimeAdapter } from "src/linting/orchestration/runtime/file_linting/node_worker_runtime_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import type {
	TypeScriptSourceKind,
	TypeScriptWorkerSourceFileAdapterProtocol,
	TypeScriptWorkerSourceFileResult,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptWorkerBootstrapInput,
	TypeScriptWorkerErrorDetails,
	TypeScriptWorkerInput,
	TypeScriptWorkerOutput,
	TypeScriptWorkerTimer,
} from "src/worker_types";

/** Responsibilities: _worker job execution_, _worker IPC delivery_. **/
export class TypeScriptWorkerEntry {
	private readonly _input: TypeScriptWorkerInput;
	private readonly _source_files: TypeScriptWorkerSourceFileAdapterProtocol;
	private readonly _worker_runtime: NodeWorkerRuntimeAdapterProtocol;

	/** Responsibilities: _source AST parser worker_. **/
	private parse_sources(): TypeScriptWorkerSourceFileResult {
		for (const source of this._input.snapshot.sources) {
			let kind: TypeScriptSourceKind = TYPESCRIPT_CACHE_OWNER;
			if (source.file.endsWith(".tsx")) {
				kind = TYPESCRIPT_JSX_SOURCE_KIND;
			}
			const result = this._source_files.worker_source_file(source.file, source.text, false, kind);
			if (result.status === "failure") {
				return result;
			}
		}
		return { status: "parsed", name: "", message: "", stack: "" };
	}

	/** Responsibilities: _worker timing measurements_. **/
	private worker_timers(started_ms: number, finished_ms: number): TypeScriptWorkerTimer[] {
		const math_adapter = new MathAdapter();
		const enqueued_ms = this._input.snapshot.enqueued_at_ms;
		const shard_name = this._input.files[0] ?? "empty";
		const queue_ms = math_adapter.max(0, started_ms - enqueued_ms);
		const parse_ms = finished_ms - started_ms;
		return [
			{ name: `typescript.worker.shard.${shard_name}.queue`, duration_ms: queue_ms },
			{ name: `typescript.worker.shard.${shard_name}.parse`, duration_ms: parse_ms },
			{ name: `typescript.worker.shard.${shard_name}.completion`, duration_ms: finished_ms - enqueued_ms },
		];
	}

	/** Responsibilities: _worker analysis result_. **/
	private successful_output(): TypeScriptWorkerOutput {
		const started_ms = this._worker_runtime.current_time_ms();
		const parse_result = this.parse_sources();
		if (parse_result.status === "failure") {
			return this.failure_output({
				name: parse_result.name,
				message: parse_result.message,
				stack: parse_result.stack,
			});
		}
		const finished_ms = this._worker_runtime.current_time_ms();
		return {
			ok: true,
			parsed_files: this._input.files.length,
			violations: [],
			timers: this.worker_timers(started_ms, finished_ms),
			error: "",
			stack: "",
		};
	}

	/** Responsibilities: _worker failure output_. **/
	private failure_output(error_details: TypeScriptWorkerErrorDetails): TypeScriptWorkerOutput {
		const stack = this._worker_runtime.format_worker_error(error_details);
		return {
			ok: false,
			parsed_files: 0,
			violations: [],
			timers: [],
			error: "TypeScript worker execution failed.",
			stack,
		};
	}

	/** Responsibilities: _worker error field selection_. **/
	private descriptor_string(descriptor: PropertyDescriptor, fallback: string): string {
		const value = descriptor.value;
		if (typeof value === "string") {
			return value;
		}
		return fallback;
	}

	/** Responsibilities: _worker result dispatch_. **/
	private output(): TypeScriptWorkerOutput {
		try {
			return this.successful_output();
		} catch (error) {
			const fallback_message = String(error);
			let details: TypeScriptWorkerErrorDetails = { name: "Error", message: fallback_message, stack: "" };
			if (typeof error === "object" && error !== null) {
				const name_descriptor = Object.getOwnPropertyDescriptor(error, "name") ?? {};
				const message_descriptor = Object.getOwnPropertyDescriptor(error, "message") ?? {};
				const stack_descriptor = Object.getOwnPropertyDescriptor(error, "stack") ?? {};
				details = {
					name: this.descriptor_string(name_descriptor, "Error"),
					message: this.descriptor_string(message_descriptor, fallback_message),
					stack: this.descriptor_string(stack_descriptor, ""),
				};
			}
			return this.failure_output(details);
		}
	}

	/** Responsibilities: _worker entry initialization_. **/
	public constructor(
		input: TypeScriptWorkerInput,
		source_files: TypeScriptWorkerSourceFileAdapterProtocol,
		worker_runtime: NodeWorkerRuntimeAdapterProtocol,
	) {
		this._input = input;
		this._source_files = source_files;
		this._worker_runtime = worker_runtime;
	}

	/** Responsibilities: _worker completion signaling_, _worker result delivery_. **/
	public deliver(output: TypeScriptWorkerOutput): void {
		this._input.port.postMessage(output);
		const control = new Int32Array(this._input.control);
		this._worker_runtime.complete_worker(control);
		this._input.port.close();
	}

	/** Responsibilities: _worker analysis dispatch_. **/
	public run(): void {
		this.deliver(this.output());
	}
}

(() => {
	const worker_runtime = new NodeWorkerRuntimeAdapter();
	if (worker_runtime.main_thread()) {
		return;
	}
	const input: TypeScriptWorkerBootstrapInput = worker_runtime.bootstrap_input();
	const adapter_set = new TypeScriptAstAdapters();
	const ast_adapters = adapter_set.dependencies();
	const source_files = ast_adapters.compiler.source_files;
	input.port.once("message", (encoded: Uint8Array) => {
		const snapshot = worker_runtime.snapshot(encoded);
		const worker_input: TypeScriptWorkerInput = {
			files: input.files,
			control: input.control,
			port: input.port,
			snapshot,
		};
		const entry = new TypeScriptWorkerEntry(worker_input, source_files, worker_runtime);
		entry.run();
	});
})();
