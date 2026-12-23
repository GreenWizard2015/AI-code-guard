import type { SystemFailureClassificationContract } from "src/analysis_protocols";
import type { LintExecutionCacheContract } from "src/cache_protocols";
import type { IOContract } from "src/io/protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeCryptoAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeUniqueTokenAdapterProtocol } from "src/node_adapter_protocols";
import type { LintInputFiles } from "src/project_analysis_types";
import type { ProjectAnalysisIdentityContract } from "src/runtime_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { LintInputDiscoveryContract, ProjectSourceIOContract } from "src/source_protocols";
import type { CliOptions } from "src/task_types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";

export type CacheDirectorySnapshot = {
	directories: Set<string>;
	entries: Map<string, string[]>;
};

export type LintExecutionCachePreparerOptions = {
	options: CliOptions;
	stage_timer: LintStageTimerContract;
	lint_input_discovery: LintInputDiscoveryContract;
	file_io: IOContract;
	source_io: ProjectSourceIOContract;
	analysis_identity: ProjectAnalysisIdentityContract;
	path_adapter: NodePathAdapterProtocol;
	crypto_adapter: NodeCryptoAdapterProtocol;
	unique_token_adapter: NodeUniqueTokenAdapterProtocol;
	typescript: TypeScriptModuleAdapterDependencies;
};

export type CompleteCachePreparation = {
	cache: LintExecutionCacheContract;
	inputs: LintInputFiles;
	source_texts: ReadonlyMap<string, string>;
	snapshot_complete: boolean;
};

export type LintExecutionCacheSourceOptions = {
	source_texts: ReadonlyMap<string, string>;
	source_snapshot_complete: boolean;
	source_io: ProjectSourceIOContract;
};

export type LintExecutionCacheIOOptions = {
	file_io: IOContract;
	temporary_write_paths: Set<string>;
};

export type LintExecutionCacheAdapters = {
	path: NodePathAdapterProtocol;
	crypto: NodeCryptoAdapterProtocol;
	unique_token: NodeUniqueTokenAdapterProtocol;
	typescript: TypeScriptModuleAdapterDependencies;
};

export type LintExecutionCacheContextOptions = {
	root: string;
	inputs: LintInputFiles;
	options: CliOptions;
	analysis_identity: ProjectAnalysisIdentityContract;
	source: LintExecutionCacheSourceOptions;
	io: LintExecutionCacheIOOptions;
	adapters: LintExecutionCacheAdapters;
};

/** Responsibilities: _global cache lifecycle dependencies_. **/
export type GlobalCacheLifecycleOptions = {
	readonly cache_directory: string;
	readonly file_io: IOContract;
	readonly failure_classification: SystemFailureClassificationContract;
	readonly temporary_write_paths: Set<string>;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly unique_token_adapter: NodeUniqueTokenAdapterProtocol;
	readonly preserve_publication_failure: boolean;
};

/** Responsibilities: _temporary writer identity outcomes_. **/
export type GlobalAnalysisCacheWriterIdentity = {
	readonly recognized: boolean;
	readonly process_id: number;
};

/** Responsibilities: _global cache cleanup request_. **/
export type GlobalAnalysisCacheCleanupRequest = {
	readonly current_record: string;
	readonly remove_records: boolean;
};

/** Responsibilities: _atomic cache publication attempt_. **/
export type CachePublicationAttempt = {
	readonly temporary_path: string;
	readonly record_path: string;
	readonly contents: string;
};

/** Responsibilities: _cache publication cleanup failure handling_. **/
export type CallableCacheCleanupFailureHandler = (message: string) => never;
