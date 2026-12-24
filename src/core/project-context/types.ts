import type { TypeScriptSourceFileCacheAdapterProtocol } from "src/core/context/type_script_source_file_cache_types";
import type { ProjectContextAdapters } from "src/core/context/types";
import type { SourceFileMapResolverCacheContract, WorkerUrlPathsContract } from "src/core/project-source/types";
import type { PythonSourceAstBatch } from "src/core/python-ast/types";
import type { IOContract } from "src/io/protocols";
import type { LintReportMode, LintReportOptions } from "src/lint_execution_types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeRuntimeAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import type {
	DirectoryFileSet,
	LintRunInventory,
	LintRunState,
	ProjectRuleSnapshots,
} from "src/project_analysis_types";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { PythonAstDataContract, PythonSourceFilesContract } from "src/python_protocols";
import type { ProjectAnalysisIdentityContract } from "src/runtime_protocols";
import type { LintProjectContextContract, LintStageTimerContract } from "src/shared_services_protocols";
import type {
	LintInputFileSelectorContract,
	ProjectSourceIOContract,
	ProjectSourceScanContract,
	PythonImportFileIndexContract,
} from "src/source_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { NormalizedAstFile } from "src/types";
import type ts from "typescript";

export type LintRunProjectState = {
	readonly inventory: LintRunInventory;
	readonly context: LintProjectContextContract;
};

export type ProjectContextAssemblyOptions = {
	repo_root: string;
	files: string[];
	texts: ReadonlyMap<string, string>;
	source_files: Map<string, ts.SourceFile>;
	typescript_parses: number;
	python_batch: PythonSourceBatchPreparation;
	source_preparation: ProjectSourcePreparationContract;
	stage_timer: LintStageTimerContract;
	virtual_project: boolean;
	source_io: ProjectSourceIOContract;
};

export type SourceRecordCreationOptions = {
	repo_root: string;
	files: string[];
	texts: ReadonlyMap<string, string>;
	source_files: Map<string, ts.SourceFile>;
	stage_timer: LintStageTimerContract;
	virtual_project: boolean;
	source_io: ProjectSourceIOContract;
};

/** Responsibilities: _project context dependencies_. **/
export type LintProjectContextCreatorOptions = {
	node_runtime_adapter: NodeRuntimeAdapterProtocol;
	python_ast_parser: PythonAstDataContract;
	analysis_identity: ProjectAnalysisIdentityContract;
	project_context_adapters: ProjectContextAdapters;
	type_node_adapter: TypeScriptAstTypeNodeAdapterProtocol;
	source_io: ProjectSourceIOContract;
	file_io: IOContract;
	ts_source_cache: TypeScriptSourceFileCacheAdapterProtocol;
	map_cache: SourceFileMapResolverCacheContract;
	registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
};

export type LintProjectContextSnapshot = {
	repo_root: string;
	files: readonly string[];
	texts: ReadonlyMap<string, string>;
	stage_timer: LintStageTimerContract;
	virtual_project: boolean;
	source_io: ProjectSourceIOContract;
};

export type ProjectContextSourcePreparationOptions = {
	repo_root: string;
	files: string[];
	texts: ReadonlyMap<string, string>;
	stage_timer: LintStageTimerContract;
	virtual_project: boolean;
	source_io: ProjectSourceIOContract;
};

export type PythonSourceBatchPreparation = {
	source_files: PythonSourceFilesContract;
	batch: PythonSourceAstBatch;
};

/** Responsibilities: _TypeScript source preparation output_. **/
export type TypeScriptSourcePreparationResult = {
	source_files: Map<string, ts.SourceFile>;
	parsed_file_total: number;
};

/** Responsibilities: _project language source preparation_, _AST batch completion_. **/
export interface ProjectSourcePreparationContract {
	typescript_source_files(): TypeScriptSourcePreparationResult;
	begin_python_ast(): PythonSourceBatchPreparation;
	complete_python_ast(preparation: PythonSourceBatchPreparation): ReadonlyMap<string, NormalizedAstFile>;
}

export type ProjectSourcePreparationOptions = {
	files: string[];
	texts: ReadonlyMap<string, string>;
	repo_root: string;
	path_adapter: NodePathAdapterProtocol;
	stage_timer: LintStageTimerContract;
	virtual_project: boolean;
	python_ast_parser: PythonAstDataContract;
	ts_source_cache: TypeScriptSourceFileCacheAdapterProtocol;
};

export type ProjectTextSnapshotOptions = {
	repo_root: string;
	files: string[];
	ignore_files: readonly string[];
	provided_texts: ReadonlyMap<string, string>;
	configuration_snapshot_complete: boolean;
	stage_timer: LintStageTimerContract;
	virtual_project: boolean;
	source_io: ProjectSourceIOContract;
	path_adapter: NodePathAdapterProtocol;
	typescript: TypeScriptModuleAdapterDependencies;
};

export type LintRunStateSelectionDependencies = {
	readonly reporting_root: string;
	readonly input_file_selector: LintInputFileSelectorContract;
};

export type LintRunStateAnalysisDependencies = {
	readonly python_parser: PythonAstDataContract;
	readonly ts_source_cache: TypeScriptSourceFileCacheAdapterProtocol;
	readonly analysis_identity: ProjectAnalysisIdentityContract;
	readonly project_context_adapters: ProjectContextAdapters;
	readonly registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
};

export type LintRunStateSourceDependencies = {
	readonly file_io: IOContract;
	readonly source_io: ProjectSourceIOContract;
	readonly python_import_index: PythonImportFileIndexContract;
	readonly worker_url_paths: WorkerUrlPathsContract;
};

export type LintRunStateContextDependencies = {
	readonly selection: LintRunStateSelectionDependencies;
	readonly analysis: LintRunStateAnalysisDependencies;
	readonly sources: LintRunStateSourceDependencies;
};

export type LintRunStateContextOptions = {
	report: LintReportOptions;
	mode: LintReportMode;
	dependencies: LintRunStateContextDependencies;
};

/** Responsibilities: _lint state assembly_. **/
export interface LintRunStateContextContract {
	state(): LintRunState;
}

/** Responsibilities: _project source scope dependencies_. **/
export type ProjectSourceScopeOptions = {
	root: string;
	path_adapter: NodePathAdapterProtocol;
	project_files: readonly string[];
	context: LintProjectContextContract;
	ignored_files: ReadonlySet<string>;
	scanner: ProjectSourceScanContract;
	file_io: IOContract;
	directory_files: DirectoryFileSet;
	project_rule_snapshots: ProjectRuleSnapshots;
};
