import type { Buffer as NodeBuffer } from "node:buffer";
import type {
	ChildProcess,
	SpawnOptions,
	SpawnSyncOptionsWithBufferEncoding,
	SpawnSyncReturns,
} from "node:child_process";
import type { IOContract } from "src/io/protocols";
import type { NodeCryptoAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeUniqueTokenAdapterProtocol } from "src/node_adapter_protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeRuntimeAdapterProtocol } from "src/node_adapter_protocols";
import type { PythonAstProcessLauncherContract } from "src/python_protocols";
import type {
	PythonAstWorkerBatchContract,
	PythonAstWorkerCapabilityContract,
	PythonAstWorkerContract,
	PythonAstWorkerLeaseOwnerContract,
} from "src/python_protocols";
import type { ProjectAnalysisIdentityContract } from "src/runtime_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { NormalizedAstFile } from "src/types";

/** Responsibilities: _Python AST bridge dependencies_. **/
export type PythonAstBridgeDependencies = {
	readonly node_runtime_adapter: NodeRuntimeAdapterProtocol;
	readonly process_launcher: PythonAstProcessLauncherContract;
	readonly reporting_root: string;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly crypto_adapter: NodeCryptoAdapterProtocol;
	readonly unique_token_adapter: NodeUniqueTokenAdapterProtocol;
};

export type CallableSpawnProcess = (
	command: string,
	arguments_list: readonly string[],
	options: SpawnOptions,
) => ChildProcess;

export type CallableSpawnSynchronousProcess = (
	command: string,
	arguments_list: readonly string[],
	options: SpawnSyncOptionsWithBufferEncoding,
) => SpawnSyncReturns<NodeBuffer>;

export type PythonAstSpawnRequest = {
	command: string;
	arguments_list: readonly string[];
	options: SpawnOptions;
};

export type PythonAstSpawnSyncRequest = {
	command: string;
	arguments_list: readonly string[];
	options: SpawnSyncOptionsWithBufferEncoding;
};

export type PythonAstCacheReadOptions = {
	texts: readonly string[];
	files: readonly string[];
	repo_root: string;
	results: Map<number, NormalizedAstFile>;
	stage_timer: LintStageTimerContract;
	stage_prefix: string;
};
export type PythonAstCacheWriteOptions = {
	texts: readonly string[];
	files: readonly string[];
	indexes: readonly number[];
	parsed: readonly NormalizedAstFile[];
	repo_root: string;
	stage_timer: LintStageTimerContract;
	stage_prefix: string;
};
export type PythonBatchAstOptions = {
	texts: readonly string[];
	stage_timer: LintStageTimerContract;
	stage_prefix: string;
	files: readonly string[];
	repo_root: string;
};
export type PythonAstBatchCacheOptions = {
	readonly parsed_ast_cache: Map<string, NormalizedAstFile>;
	readonly disk_cache_enabled: boolean;
	readonly analysis_identity: ProjectAnalysisIdentityContract;
	readonly file_io: IOContract;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly crypto_adapter: NodeCryptoAdapterProtocol;
	readonly unique_token_adapter: NodeUniqueTokenAdapterProtocol;
};
export type PythonAstCachePreparation = {
	results: Map<number, NormalizedAstFile>;
	missing_indexes: readonly number[];
	missing_texts: readonly string[];
};
export type PythonAstCacheBatch = {
	options: PythonBatchAstOptions;
	cache: PythonAstCachePreparation;
};
export type PythonSourceAstBatch = {
	files: readonly string[];
	batch_id: string;
};

/** Responsibilities: _worker source collection_, _worker response shape_. **/
export type PythonAstWorkerAsts = ReadonlyMap<string, NormalizedAstFile>;
export type PythonAstStageTiming = { name: string; duration_ms: number };
export type PythonAstWorkerTimings = {
	ast_parse_ms: number;
	ast_build_ms: number;
	ast_stages: PythonAstStageTiming[];
};
export type PythonAstWorkerResponse = {
	batch_id: string;
	asts: PythonAstWorkerAsts;
	timings: PythonAstWorkerTimings;
};

/** Responsibilities: _Python AST worker construction_. **/
export type PythonAstWorkerOptions = {
	arguments_list: string[];
	options: SpawnOptions;
	persistent: boolean;
	io_timeout_ms: number;
	process_launcher: PythonAstProcessLauncherContract;
};

/** Responsibilities: _process worker lease ownership_. **/
export type PythonAstWorkerRegistryEntry = {
	worker: PythonAstWorkerContract;
	leases: Set<string>;
};

/** Responsibilities: _Python AST parser configuration_. **/
export type PythonAstBridgeOptions = {
	readonly worker: PythonAstWorkerCapabilityContract;
	readonly analysis_identity: ProjectAnalysisIdentityContract;
	readonly default_stage_timer: LintStageTimerContract;
	readonly split_batch_enabled: boolean;
	readonly file_io: IOContract;
	readonly cache_enabled: boolean;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly crypto_adapter: NodeCryptoAdapterProtocol;
	readonly unique_token_adapter: NodeUniqueTokenAdapterProtocol;
};

/** Responsibilities: _worker session state_. **/
export type PythonAstWorkerSessionOptions = {
	workers: Map<string, PythonAstWorkerRegistryEntry>;
	key: string;
	lease_id: string;
	worker_instance: PythonAstWorkerContract;
	lease_owner: PythonAstWorkerLeaseOwnerContract;
};

/** Responsibilities: _worker session close lifecycle_. **/
export type PythonAstWorkerCloseState = {
	started: boolean;
	completion: Promise<void>;
};

/** Responsibilities: _pending Python batch state_, _worker batch ownership_. **/
export type PythonBatchAstPreparation = {
	options: PythonBatchAstOptions;
	cache: PythonAstCachePreparation;
	worker_batch: PythonAstWorkerBatchContract;
	started_at: number;
};
