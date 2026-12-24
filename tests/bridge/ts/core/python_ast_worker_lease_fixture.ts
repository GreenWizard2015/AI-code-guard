import type { SpawnOptions } from "node:child_process";
import { AstModel } from "src/core/ast_model";
import { PYTHON_AST_WORKER_REGISTRIES } from "src/core/python-ast/constants";
import { PythonAstWorkerRegistry } from "src/core/python-ast/python_ast_worker_registry";
import type { PythonAstWorkerRegistryEntry } from "src/core/python-ast/types";
import type { NodeProcessAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeUniqueTokenAdapterProtocol } from "src/node_adapter_protocols";
import type { PythonAstProcessLauncherContract } from "src/python_protocols";
import type { PythonAstWorkerSessionContract } from "src/python_protocols";
import { PythonCacheWorker } from "tests/bridge/ts/core/python-cache-worker";
import type {
	PythonAstWorkerDeferredShutdown,
	PythonAstWorkerLeaseFixtureState,
	PythonAstWorkerShutdownContinuation,
} from "tests/bridge/ts/core/types";

/** Responsibilities: _in-memory worker registry setup_, _lease fixture cleanup_. **/
export class PythonAstWorkerLeaseFixture {
	private readonly _arguments_list: string[];
	private readonly _options: SpawnOptions;
	private readonly _key: string;
	private readonly _worker: PythonCacheWorker;
	private readonly _registry_entries: Map<string, PythonAstWorkerRegistryEntry>;
	private readonly _process_adapter: NodeProcessAdapterProtocol;

	/** Responsibilities: _fixture state initialization_. **/
	public constructor(scenario: string, process_adapter: NodeProcessAdapterProtocol) {
		const arguments_list = ["in-memory-worker", scenario];
		const options = { cwd: `/virtual/${scenario}` };
		const key = JSON.stringify([arguments_list, options]);
		const ast_model = new AstModel("python");
		const worker = new PythonCacheWorker(ast_model.empty_ast_file());
		const registry_entries = new Map(PYTHON_AST_WORKER_REGISTRIES.get(process_adapter) ?? []);
		registry_entries.set(key, { worker, leases: new Set<string>() });
		PYTHON_AST_WORKER_REGISTRIES.set(process_adapter, registry_entries);
		this._arguments_list = arguments_list;
		this._options = options;
		this._key = key;
		this._worker = worker;
		this._registry_entries = registry_entries;
		this._process_adapter = process_adapter;
	}

	/** Responsibilities: _fixture state access_. **/
	public state(): PythonAstWorkerLeaseFixtureState {
		return {
			arguments_list: this._arguments_list,
			options: this._options,
			key: this._key,
			worker: this._worker,
			registry_entries: this._registry_entries,
		};
	}

	/** Responsibilities: _test registry entry cleanup_. **/
	public cleanup(): void {
		this._registry_entries.delete(this._key);
	}

	/** Responsibilities: _worker lease closure_, _canceled batch collection_. **/
	public async close_session(session: PythonAstWorkerSessionContract, worker: PythonCacheWorker): Promise<string[]> {
		try {
			await session.close();
			return worker.cancelled_batch_ids();
		} finally {
			this.cleanup();
		}
	}

	/** Responsibilities: _worker registry setup_. **/
	public registry(
		process_launcher: PythonAstProcessLauncherContract,
		unique_token_adapter: NodeUniqueTokenAdapterProtocol,
	): PythonAstWorkerRegistry {
		return new PythonAstWorkerRegistry(this._process_adapter, process_launcher, unique_token_adapter);
	}

	/** Responsibilities: _deferred worker shutdown_. **/
	public async deferred_shutdown(registry: PythonAstWorkerRegistry): Promise<PythonAstWorkerDeferredShutdown> {
		this._worker.fail_close_times(1);
		this._worker.defer_exit();
		const close_requested = this._worker.wait_for_close_request();
		const close_completion = registry.close().then(
			() => "",
			(error) => String(error),
		);
		const settled_before_exit = await Promise.race([
			close_completion.then(() => true),
			close_requested.then(() => false),
		]);
		this._worker.complete_exit();
		const close_error = await close_completion;
		return { close_error, settled_before_exit };
	}

	/** Responsibilities: _worker shutdown continuation_. **/
	public async shutdown_after_failure(registry: PythonAstWorkerRegistry): Promise<PythonAstWorkerShutdownContinuation> {
		const state = this.state();
		const model = new AstModel("python");
		const empty_ast = model.empty_ast_file();
		const later_worker = new PythonCacheWorker(empty_ast);
		state.registry_entries.set("later-worker", { worker: later_worker, leases: new Set<string>() });
		this._worker.fail_close_times(1);
		const shutdown_error = await registry.close().then(
			() => "",
			(error) => String(error),
		);
		const later_worker_closed = later_worker.close_call_count() === 1;
		return { shutdown_error, later_worker_closed };
	}

	/** Responsibilities: _worker configuration isolation_. **/
	public async distinct_workers_for_options(
		registry: PythonAstWorkerRegistry,
		second_options: SpawnOptions,
	): Promise<boolean> {
		const first_state = this.state();
		const first = registry.worker_session(first_state.arguments_list, first_state.options);
		const second = registry.worker_session(first_state.arguments_list, second_options);
		const distinct = first.worker() !== second.worker();
		try {
			await first.close();
			await second.close();
			return distinct;
		} finally {
			this.cleanup();
		}
	}
}
