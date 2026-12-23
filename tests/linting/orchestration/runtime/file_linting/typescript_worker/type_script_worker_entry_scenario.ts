import { performance } from "node:perf_hooks";
import { MessageChannel, receiveMessageOnPort } from "node:worker_threads";
import type { TypeScriptWorkerInput, TypeScriptWorkerOutput, TypeScriptWorkerParseSource } from "src/worker_types";
import type { CallableTypeScriptWorkerEntryFactory } from "tests/linting/orchestration/runtime/file_linting/typescript_worker/types";

/** Responsibilities: _worker entry scenarios_, _worker timer observations_. **/
export class TypeScriptWorkerEntryScenario {
	/** Responsibilities: _worker output collection_. **/
	private worker_output(
		files: readonly string[],
		sources: readonly TypeScriptWorkerParseSource[],
		entry_factory: CallableTypeScriptWorkerEntryFactory,
	): TypeScriptWorkerOutput {
		const channel = new MessageChannel();
		const input: TypeScriptWorkerInput = {
			files,
			control: new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT),
			port: channel.port1,
			snapshot: { sources, enqueued_at_ms: performance.timeOrigin + performance.now() },
		};
		const entry = entry_factory(input);
		entry.run();
		const received = receiveMessageOnPort(channel.port2);
		channel.port1.close();
		channel.port2.close();
		if (received === undefined) {
			return { ok: false, parsed_files: 0, violations: [], timers: [], error: "No worker response", stack: "" };
		}
		return received.message;
	}

	/** Responsibilities: _assigned source worker results_. **/
	public assigned_source_result(entry_factory: CallableTypeScriptWorkerEntryFactory): boolean {
		const output = this.worker_output(
			["/virtual/project/first.ts", "/virtual/project/second.ts"],
			[
				{ file: "/virtual/project/first.ts", text: "export const first = 1;" },
				{ file: "/virtual/project/second.ts", text: "export const second = 2;" },
			],
			entry_factory,
		);
		if (!output.ok || output.parsed_files !== 2) {
			return false;
		}
		if (output.violations.length > 0 || output.error !== "" || output.stack !== "") {
			return false;
		}
		return true;
	}

	/** Responsibilities: _assigned source worker timers_. **/
	public assigned_source_timer(timer_name: string, entry_factory: CallableTypeScriptWorkerEntryFactory): boolean {
		const file = "/virtual/project/first.ts";
		const output = this.worker_output([file], [{ file, text: "export const first = 1;" }], entry_factory);
		return output.timers.some((timer) => timer.name === timer_name);
	}

	/** Responsibilities: _worker failure output_. **/
	public failure_result(entry_factory: CallableTypeScriptWorkerEntryFactory): TypeScriptWorkerOutput {
		const file = "/virtual/project/failure.ts";
		return this.worker_output([file], [{ file, text: "export const failure = 1;" }], entry_factory);
	}

	/** Responsibilities: _empty shard worker results_. **/
	public empty_shard_result(entry_factory: CallableTypeScriptWorkerEntryFactory): boolean {
		const output = this.worker_output([], [], entry_factory);
		if (!output.ok || output.parsed_files !== 0) {
			return false;
		}
		if (output.violations.length > 0 || output.error !== "" || output.stack !== "") {
			return false;
		}
		return true;
	}

	/** Responsibilities: _empty shard worker timers_. **/
	public empty_shard_timer(timer_name: string, entry_factory: CallableTypeScriptWorkerEntryFactory): boolean {
		const output = this.worker_output([], [], entry_factory);
		return output.timers.some((timer) => timer.name === timer_name);
	}
}
