import type { SpawnOptions, SpawnSyncOptionsWithStringEncoding } from "node:child_process";
import { PYTHON_BRIDGE_DIRECTORY } from "src/constants";
import {
	COVERAGE_MODULE,
	COVERAGE_PARALLEL_MODE_ARGUMENT,
	COVERAGE_RUN_COMMAND,
	NODE_ENV_VARIABLE,
	PATH_ENV_VARIABLE,
} from "src/core/constants";
import { PYTHON_AST_WORKER_ARGUMENT, PYTHON_AST_WORKER_IO_TIMEOUT_MS } from "src/core/python-ast/constants";
import { PythonAstWorker } from "src/core/python-ast/python_ast_worker.mjs";
import type {
	PythonAstBridgeDependencies,
	PythonAstBridgeOptions,
	PythonAstWorkerOptions,
} from "src/core/python-ast/types";
import { NodeFileIO } from "src/io/node_file_io";
import type { IOContract } from "src/io/protocols";
import type { NodeCryptoAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeUniqueTokenAdapterProtocol } from "src/node_adapter_protocols";
import type { NodePathAdapterProtocol, NodeRuntimeAdapterProtocol } from "src/node_adapter_protocols";
import { ProjectAnalysisIdentity } from "src/project_analysis_identity";
import type { PythonAstProcessLauncherContract } from "src/python_protocols";
import type { PythonAstWorkerContract } from "src/python_protocols";
import type { ProjectAnalysisIdentityContract } from "src/runtime_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";

/** Responsibilities: _Python bridge configuration_, _worker construction_, _cache identity composition_. **/
export class PythonAstBridge {
	public readonly _worker: PythonAstWorkerContract;
	public readonly _analysis_identity: ProjectAnalysisIdentityContract;
	public readonly _split_batch_enabled = false;
	public readonly _file_io: IOContract;
	public readonly _cache_enabled: boolean;
	public readonly _process_launcher: PythonAstProcessLauncherContract;
	private readonly _reporting_root: string;
	private readonly _python_bridge_path: string;
	private readonly _python_path: string;
	private readonly _crypto_adapter: NodeCryptoAdapterProtocol;
	private readonly _unique_token_adapter: NodeUniqueTokenAdapterProtocol;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _node_runtime_adapter: NodeRuntimeAdapterProtocol;
	private readonly bridge_file_name = "src/python-bridge/python_bridge_entrypoint.py";

	/** Responsibilities: _construction command-line arguments bridge_. **/
	private bridge_file_arguments(bridge_file: string, batch: boolean): string[] {
		if (!batch) {
			return [bridge_file];
		}
		return [bridge_file, "--batch"];
	}
	/** Responsibilities: _default worker composition_. **/
	public constructor(dependencies: PythonAstBridgeDependencies) {
		const { process_launcher, reporting_root, path_adapter, crypto_adapter, node_runtime_adapter } = dependencies;
		this._reporting_root = reporting_root;
		this._path_adapter = path_adapter;
		this._node_runtime_adapter = node_runtime_adapter;
		this._crypto_adapter = crypto_adapter;
		this._unique_token_adapter = dependencies.unique_token_adapter;
		this._process_launcher = process_launcher;
		this._python_bridge_path = this._path_adapter.resolve(this._reporting_root, PYTHON_BRIDGE_DIRECTORY);
		this._python_path = [this._python_bridge_path, this._reporting_root].join(this._path_adapter.delimiter());
		const resolved_file_io: IOContract = new NodeFileIO(this._reporting_root);
		this._file_io = resolved_file_io;
		const worker_options: PythonAstWorkerOptions = {
			arguments_list: this.worker_arguments(),
			options: this.worker_options(),
			persistent: false,
			io_timeout_ms: PYTHON_AST_WORKER_IO_TIMEOUT_MS,
			process_launcher,
		};
		this._worker = new PythonAstWorker(worker_options);
		const process_environment = this._node_runtime_adapter.environment();
		const runtime_search_path = process_environment[PATH_ENV_VARIABLE] ?? "";
		this._analysis_identity = new ProjectAnalysisIdentity(
			this._file_io,
			this._crypto_adapter,
			this._path_adapter,
			this._reporting_root,
			runtime_search_path,
		);
		this._cache_enabled = process_environment[NODE_ENV_VARIABLE] !== "test";
	}

	/** Responsibilities: _resolution Python bridge entrypoint_. **/
	public bridge_path(): string {
		const bridge_file = this._path_adapter.resolve(this._reporting_root, this.bridge_file_name);
		if (!this._file_io.file(bridge_file).path_exists()) {
			throw new Error("Python AST bridge script was not found.");
		}
		return bridge_file;
	}

	/** Responsibilities: _construction arguments one-shot Python_. **/
	public bridge_arguments(batch = false): string[] {
		const coverage_key = "COVERAGE_PROCESS_START";
		const bridge_file = this.bridge_path();
		const bridge_arguments = this.bridge_file_arguments(bridge_file, batch);
		const process_environment = this._node_runtime_adapter.environment();
		const coverage_configuration = process_environment[coverage_key];
		if (coverage_configuration === undefined || !coverage_configuration.trim()) {
			return bridge_arguments;
		}
		return ["-m", COVERAGE_MODULE, COVERAGE_RUN_COMMAND, COVERAGE_PARALLEL_MODE_ARGUMENT, ...bridge_arguments];
	}

	/** Responsibilities: _construction arguments persistent Python_. **/
	public worker_arguments(): string[] {
		return [...this.bridge_arguments(), PYTHON_AST_WORKER_ARGUMENT];
	}

	/** Responsibilities: _construction synchronous process options_. **/
	public bridge_options(text: string): SpawnSyncOptionsWithStringEncoding {
		return {
			input: `code:${text}`,
			encoding: "utf8" as const,
			maxBuffer: 4 * 1024 * 1024,
			env: { ...this._node_runtime_adapter.environment(), PYTHONPATH: this._python_path },
		};
	}

	/** Responsibilities: _persistent-worker process options construction_. **/
	public worker_options(): SpawnOptions {
		const bridge_options = this.bridge_options("");
		return {
			stdio: ["pipe", "pipe", "pipe"],
			env: bridge_options.env,
		};
	}

	/** Responsibilities: _Python AST parser options_. **/
	public options(default_stage_timer: LintStageTimerContract): PythonAstBridgeOptions {
		return {
			worker: this._worker,
			analysis_identity: this._analysis_identity,
			default_stage_timer,
			split_batch_enabled: this._split_batch_enabled,
			file_io: this._file_io,
			cache_enabled: this._cache_enabled,
			path_adapter: this._path_adapter,
			crypto_adapter: this._crypto_adapter,
			unique_token_adapter: this._unique_token_adapter,
		};
	}
}
