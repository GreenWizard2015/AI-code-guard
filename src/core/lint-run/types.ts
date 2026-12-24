import type { SpawnOptions } from "node:child_process";
import type { TypeScriptSourceFileCacheAdapterProtocol } from "src/core/context/type_script_source_file_cache_types";
import type { ProjectContextAdapters } from "src/core/context/types";
import type { WorkerUrlPathsContract } from "src/core/project-source/types";
import type { IOContract } from "src/io/protocols";
import type { LintReportMode } from "src/lint_execution_types";
import type { FilterCheckStateContract } from "src/lint_execution_types";
import type { NodeCryptoAdapterProtocol } from "src/node_adapter_protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeRuntimeAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import type { LintInputFiles } from "src/project_analysis_types";
import type { LintRunResult } from "src/project_analysis_types";
import type {
	PythonAstDataContract,
	PythonAstProcessLauncherContract,
	PythonAstWorkerCapabilityContract,
	PythonAstWorkerRegistryContract,
	PythonAstWorkerSessionContract,
} from "src/python_protocols";
import type {
	LintRunAnalysisContract,
	LintRunWorkerLifecycleContract,
	ProjectAnalysisIdentityContract,
	TextFileDiscoveryContract,
} from "src/runtime_protocols";
import type { LintRunConfigurationContract } from "src/runtime_protocols";
import type { LintExecutionReport } from "src/runtime_types";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type {
	LintInputFileSelectorContract,
	ProjectSourceIOContract,
	PythonImportFileIndexContract,
} from "src/source_protocols";
import type { CliOptions, TestTargetLink } from "src/task_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _lint runtime dependencies_. **/
export type LintRunConfigurationOptions = {
	readonly source_io: ProjectSourceIOContract;
	readonly file_io: IOContract;
	readonly ts_source_cache: TypeScriptSourceFileCacheAdapterProtocol;
	readonly python_import_index: PythonImportFileIndexContract;
	readonly worker_url_paths: WorkerUrlPathsContract;
	readonly project_context_adapters: ProjectContextAdapters;
	readonly reporting_root: string;
};

export type CliApplicationRuntimeDependencies = {
	readonly python_process_launcher: PythonAstProcessLauncherContract;
	readonly project_context_adapters: ProjectContextAdapters;
	readonly ts_source_cache: TypeScriptSourceFileCacheAdapterProtocol;
	readonly python_import_index: PythonImportFileIndexContract;
	readonly worker_url_paths: WorkerUrlPathsContract;
	readonly reporting_root: string;
};

export type ProjectLintExecutionOptions = {
	readonly lint_run_factory: LintRunConfigurationContract;
	readonly file_io: IOContract;
	readonly source_io: ProjectSourceIOContract;
	readonly analysis_identity: ProjectAnalysisIdentityContract;
	readonly project_context_adapters: ProjectContextAdapters;
	readonly typescript_ast_adapters: TypeScriptAstAdapterDependencies;
	readonly options: CliOptions;
	readonly stage_timer: LintStageTimerContract;
};

export type ProjectLintSnapshotRequest = {
	readonly inputs: LintInputFiles;
	readonly source_texts: ReadonlyMap<string, string>;
	readonly configuration_snapshot_complete: boolean;
	readonly apply_source_filters: boolean;
	readonly mode: LintReportMode;
};

export type ProjectLintSnapshotExecutionOptions = {
	readonly execution: ProjectLintExecutionOptions;
	readonly request: ProjectLintSnapshotRequest;
};

/** Responsibilities: _snapshot execution contract_. **/
export interface ProjectLintSnapshotExecutionContract {
	run(): LintExecutionReport;
}

/** Responsibilities: _lint execution_, _diagnostic reporting_. **/
export interface ProjectLintExecutionContract {
	run(): ProjectLintExecutionResult;
}

export type ProjectLintExecutionResult = {
	readonly report: LintRunResult;
	readonly test_target_links: readonly TestTargetLink[];
	readonly source_filter_check: FilterCheckStateContract;
};

export type LintRunConfigurationAssemblyOptions = {
	source_io: ProjectSourceIOContract;
	file_io: IOContract;
	path_adapter: NodePathAdapterProtocol;
	typescript_ast_adapters: TypeScriptAstAdapterDependencies;
	process_launcher: PythonAstProcessLauncherContract;
	python_import_index: PythonImportFileIndexContract;
	worker_url_paths: WorkerUrlPathsContract;
	reporting_root: string;
	registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	node_runtime_adapter: NodeRuntimeAdapterProtocol;
};

export type LintRunWorkerSessionState = {
	readonly session: PythonAstWorkerSessionContract;
	readonly worker: PythonAstWorkerCapabilityContract;
	readonly parser: PythonAstDataContract;
};

export type LintRunWorkerLifecycleOptions = {
	readonly registry: PythonAstWorkerRegistryContract;
	readonly worker_arguments: string[];
	readonly worker_options: SpawnOptions;
	readonly analysis_identity: ProjectAnalysisIdentityContract;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly crypto_adapter: NodeCryptoAdapterProtocol;
	readonly unique_token_adapter: LintRunCryptoAdapterContract;
	readonly file_io: IOContract;
	readonly cache_enabled: boolean;
};

export type LintRunConfigurationDependencies = {
	readonly input_file_selector: LintInputFileSelectorContract;
	readonly lint_run_analysis: LintRunAnalysisContract;
	readonly analysis_identity: ProjectAnalysisIdentityContract;
	readonly file_io: IOContract;
	readonly source_io: ProjectSourceIOContract;
};

export type LintRunConfigurationAssemblyResult = {
	readonly dependencies: LintRunConfigurationDependencies;
	readonly worker_lifecycle: LintRunWorkerLifecycleContract;
};

/** Responsibilities: _lint dependency assembly_, _runtime dependency grouping_. **/
export interface LintRunConfigurationAssemblyContract {
	assemble(): LintRunConfigurationAssemblyResult;
}

export type LintRunInputFileServices = {
	readonly text_files: TextFileDiscoveryContract;
	readonly input_file_selector: LintInputFileSelectorContract;
};

export type LintRunAnalysisServices = {
	readonly dependencies: LintRunConfigurationDependencies;
	readonly analysis_identity: ProjectAnalysisIdentityContract;
	readonly crypto_adapter: LintRunCryptoAdapterContract;
};

export type PythonAstWorkerResources = {
	readonly registry: PythonAstWorkerRegistryContract;
	readonly worker_arguments: string[];
	readonly worker_options: SpawnOptions;
	readonly cache_enabled: boolean;
};

/** Responsibilities: _lint cryptography integration_. **/
export interface LintRunCryptoAdapterContract extends NodeCryptoAdapterProtocol {
	unique_token(): string;
}
