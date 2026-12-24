import { PythonAstData } from "src/core/python-ast/python_ast_data";
import { PythonAstWorkerRegistry } from "src/core/python-ast/python_ast_worker_registry";
import type { LintStageTimer } from "src/lint_stage_timer";
import type { NodeProcessAdapterProtocol, NodeUniqueTokenAdapterProtocol } from "src/node_adapter_protocols";
import type { PythonAstProcessLauncherContract, PythonAstWorkerSessionContract } from "src/python_protocols";
import type { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PythonAstCacheConsumerFixture } from "tests/bridge/ts/core/python-ast-cache-consumer-fixture";
import { PythonAstWorkerLeaseFixture } from "tests/bridge/ts/core/python_ast_worker_lease_fixture";
import type { ProjectContextAdapterAssemblyAdapterProtocol } from "tests/core/types";

/** Responsibilities: _parser lease scenario_, _pending batch observations_. **/
export class PythonAstWorkerLifecycleFixture {
	private readonly _fixture: PythonAstWorkerLeaseFixture;
	private readonly _session: PythonAstWorkerSessionContract;
	private readonly _parser: PythonAstData;
	private readonly _pending_batch: string;

	/** Responsibilities: _parser lease initialization_. **/
	public constructor(
		scenario_name: string,
		adapter_assembly: ProjectContextAdapterAssemblyAdapterProtocol,
		process_adapter: NodeProcessAdapterProtocol,
		process_launcher: PythonAstProcessLauncherContract,
		unique_token_adapter: NodeUniqueTokenAdapterProtocol,
		file_io: InMemoryFileIO,
		default_stage_timer: LintStageTimer,
		batch_stage_timer: LintStageTimer,
	) {
		const context_adapters = adapter_assembly.adapters();
		this._fixture = new PythonAstWorkerLeaseFixture(scenario_name, process_adapter);
		const state = this._fixture.state();
		const registry = new PythonAstWorkerRegistry(process_adapter, process_launcher, unique_token_adapter);
		this._session = registry.worker_session(state.arguments_list, state.options);
		const cache = new PythonAstCacheConsumerFixture(file_io, default_stage_timer, context_adapters);
		this._parser = new PythonAstData({
			worker: this._session.worker(),
			analysis_identity: cache._project._identity,
			default_stage_timer: default_stage_timer,
			split_batch_enabled: true,
			file_io: cache._project._file_io,
			cache_enabled: false,
			path_adapter: cache._project._path_adapter,
			crypto_adapter: cache._project._crypto_adapter,
			unique_token_adapter: cache._project._unique_token_adapter,
		});
		this._pending_batch = this._parser.begin_batch_ast({
			texts: ["value = 2\n"],
			files: [cache._file],
			repo_root: "",
			stage_timer: batch_stage_timer,
			stage_prefix: "python-bridge",
		});
	}

	/** Responsibilities: _Python AST lease access_. **/
	public session(): PythonAstWorkerSessionContract {
		return this._session;
	}

	/** Responsibilities: _Python AST parser access_. **/
	public parser(): PythonAstData {
		return this._parser;
	}

	/** Responsibilities: _pending parser batch id_. **/
	public pending_batch(): string {
		return this._pending_batch;
	}

	/** Responsibilities: _cancelled parser batch ids_. **/
	public cancelled_batch_ids(): string[] {
		return this._fixture.state().worker.cancelled_batch_ids();
	}

	/** Responsibilities: _worker fixture cleanup_. **/
	public cleanup(): boolean {
		this._fixture.cleanup();
		return true;
	}
}
