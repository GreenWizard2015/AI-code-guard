import type { SourceFileMapResolverCacheContract } from "src/core/project-source/types";
import type { IOContract } from "src/io/protocols";
import type { TypeScriptInstanceBindingNamesContract, TypeScriptInstanceBindingsContract } from "src/model/protocols";
import type { TypeScriptAstOptionsFactoryContract } from "src/model/types";
import type { PythonProjectNames } from "src/model_types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeUniqueTokenAdapterProtocol } from "src/node_adapter_protocols";
import type {
	DeclarationPredicatesContract,
	TypeScriptAstNodeObserverRegistryConstructorContract,
	TypeScriptAstNodeObserverRegistryContract,
	TypeScriptStoredBindAliasContract,
} from "src/parser/analysis/protocols";
import type {
	LintAnalysisStage,
	LintRunCacheState,
	LintRunInventory,
	LintRunState,
	ProjectNames,
	ProjectSourceAnalysisOptionsContract,
} from "src/project_analysis_types";
import type { ViolationContract } from "src/reporting_protocols";
import type {
	ExpressionNamesContract,
	ProjectAnalysisIdentityContract,
	TextFileDiscoveryContract,
} from "src/runtime_protocols";
import type {
	CodingRuleLinterContract,
	FileViolationCollectorContract,
	LintProjectContextContract,
	LintStageTimerContract,
	StaticExpressionValuesContract,
	SyntaxContract,
} from "src/shared_services_protocols";
import type { AstPropertyBindingIndexContract, ProjectSourceIOContract } from "src/source_protocols";
import type { PythonImportFileIndexContract } from "src/source_protocols";
import type { ProjectSourceScanContract } from "src/source_protocols";
import type { LintSourceRecordData } from "src/source_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { AstClassNode, NormalizedAstFile } from "src/types";
import type { TypeScriptCallReturnAnalysisContract } from "src/typescript_analysis_protocols";
import type {
	TypeScriptExpressionAliasesContract,
	TypeScriptObjectAliasDeclarationIndexContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _TypeScript source context inputs_. **/
export type TypeScriptAstContextOptions = {
	project_root: string;
	path_adapter: NodePathAdapterProtocol;
	source_io: ProjectSourceIOContract;
	source_files: ReadonlyMap<string, ts.SourceFile>;
	map_cache: SourceFileMapResolverCacheContract;
	syntax: SyntaxContract;
	registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	ast_adapters: TypeScriptAstAdapterDependencies;
	traversal_adapter: TypeScriptAstTraversalAdapterProtocol;
};

/** Responsibilities: _TypeScript AST observer dependencies_. **/
export type TypeScriptAstObserverDependencies = {
	declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	node_dispatcher: TypeScriptAstNodeObserverRegistryContract<void>;
	ownership_node_dispatcher: TypeScriptAstNodeObserverRegistryContract<void>;
	registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
};

/** Responsibilities: _TypeScript AST alias dependencies_. **/
export type TypeScriptAstAliasDependencies = {
	stored_bind_aliases: TypeScriptStoredBindAliasContract;
	expression_names: ExpressionNamesContract;
	expression_aliases: TypeScriptExpressionAliasesContract;
	require_aliases: TypeScriptExpressionAliasesContract;
	declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
};

/** Responsibilities: _TypeScript AST value analysis dependencies_. **/
export type TypeScriptAstValueDependencies = {
	static_expression_values: StaticExpressionValuesContract;
	call_return_analysis: TypeScriptCallReturnAnalysisContract;
	declaration_predicates: DeclarationPredicatesContract;
	declaration_names: TypeScriptInstanceBindingNamesContract;
	instance_bindings: TypeScriptInstanceBindingsContract;
};

/** Responsibilities: _AST option dependency groups_. **/
export type TypeScriptAstOptionDependencyGroups = {
	readonly observers: TypeScriptAstObserverDependencies;
	readonly aliases: TypeScriptAstAliasDependencies;
	readonly values: TypeScriptAstValueDependencies;
};

/** Responsibilities: _TypeScript AST runtime dependencies_. **/
export interface TypeScriptAstRuntimeDependenciesContract {
	observer_dependencies(): TypeScriptAstObserverDependencies;
	alias_dependencies(): TypeScriptAstAliasDependencies;
	value_dependencies(): TypeScriptAstValueDependencies;
}

/** Responsibilities: _shared TypeScript AST dependency identity_. **/
export type TypeScriptAstSharedDependencies = {
	readonly declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	readonly expression_names: ExpressionNamesContract;
	readonly expression_aliases: TypeScriptExpressionAliasesContract;
};

/** Responsibilities: _TypeScript source context input_. **/
export type TypeScriptAstContextRequest = {
	file: string;
	text: string;
};

export type FileLintRunSourceOptions = {
	files: string[];
	repo_root: string;
	names: PythonProjectNames;
	context: LintProjectContextContract;
	ignored_files: ReadonlySet<string>;
	analysis_identity: ProjectAnalysisIdentityContract;
	context_identity: string;
	cache_miss_usage: number;
};

export type FileLintRunServices = {
	timers: readonly LintStageTimerContract[];
	coding_rule_linter: CodingRuleLinterContract;
	violation_collector: FileViolationCollectorContract;
	clean_cache_records: boolean;
};

export type TypeScriptWorkerProjectMetadata = {
	project_files: readonly string[];
	entry_files: readonly string[];
	ignored_directories: ReadonlySet<string>;
	directory_files: readonly string[];
	virtual_project: boolean;
};

export enum FileLintWorkerModeKind {
	Project = "project",
}

/** Responsibilities: _file worker mode data_. **/
export type FileLintWorkerMode = {
	kind: FileLintWorkerModeKind;
	metadata: TypeScriptWorkerProjectMetadata;
	scope: ProjectSourceAnalysisOptionsContract;
};

/** Responsibilities: _file lint execution options_. **/
export type FileLintRunOptions = {
	source: FileLintRunSourceOptions;
	services: FileLintRunServices;
	worker_mode: FileLintWorkerMode;
};

/** Responsibilities: _file lint source scope_. **/
export type FileLintAnalysisSourceData = {
	state: LintRunState;
	source_records: readonly LintSourceRecordData[];
	source_relative_paths: ReadonlyMap<string, string>;
	names: ProjectNames;
	stage_timer: LintStageTimerContract;
};

/** Responsibilities: _file lint execution services_. **/
export type FileLintAnalysisExecutionData = {
	analysis_identity: ProjectAnalysisIdentityContract;
	context_identity: string;
	file_io: IOContract;
	source_io: ProjectSourceIOContract;
	path_adapter: NodePathAdapterProtocol;
	registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	typescript_ast_adapters: TypeScriptAstAdapterDependencies;
	import_index: PythonImportFileIndexContract;
};

/** Responsibilities: _file lint analysis option state_. **/
export type FileLintAnalysisOptionsData = {
	source: FileLintAnalysisSourceData;
	execution: FileLintAnalysisExecutionData;
};

/** Responsibilities: _file lint analysis request_. **/
export interface FileLintAnalysisOptionsContract {
	state(): LintRunState;
	source_records(): readonly LintSourceRecordData[];
	source_relative_paths(): ReadonlyMap<string, string>;
	names(): ProjectNames;
	stage_timer(): LintStageTimerContract;
	analysis_identity(): ProjectAnalysisIdentityContract;
	context_identity(): string;
	file_io(): IOContract;
	source_io(): ProjectSourceIOContract;
	path_adapter(): NodePathAdapterProtocol;
	registry_constructor(): TypeScriptAstNodeObserverRegistryConstructorContract;
	typescript_ast_adapters(): TypeScriptAstAdapterDependencies;
	import_index(): PythonImportFileIndexContract;
}

/** Responsibilities: _file lint runtime inputs_. **/
export type FileLintRuntimeOptions = {
	analysis: FileLintAnalysisOptionsContract;
	map_cache: SourceFileMapResolverCacheContract;
	ast_options: TypeScriptAstOptionsFactoryContract;
	property_bindings: AstPropertyBindingIndexContract;
};

/** Responsibilities: _unused Python source analysis_. **/
export interface UnusedCodeScannerContract {
	collect_scanner_violations(
		repo_root: string,
		scanner: ProjectSourceScanContract,
		python_files: readonly string[],
	): ViolationContract[];
}

/** Responsibilities: _lint analysis dependencies_. **/
export type LintRunAnalysisOptions = {
	text_files: TextFileDiscoveryContract;
	analysis_identity: ProjectAnalysisIdentityContract;
	file_io: IOContract;
	source_io: ProjectSourceIOContract;
	unused_code: UnusedCodeScannerContract;
	registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	python_import_index: PythonImportFileIndexContract;
	path_adapter: NodePathAdapterProtocol;
	unique_token_adapter: NodeUniqueTokenAdapterProtocol;
	typescript_ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _lint stage context_. **/
export type LintRunAnalysisStageRequest = {
	readonly stage: LintAnalysisStage;
};

/** Responsibilities: _environment violation collection inputs_. **/
export type CollectEnvironmentViolationsRequest = {
	readonly environment_root: string;
	readonly inventory: LintRunInventory;
	readonly project_context: LintProjectContextContract;
	readonly source_scanner: ProjectSourceScanContract;
	readonly cache: LintRunCacheState;
	readonly source_texts: ReadonlyMap<string, string>;
	readonly timer: LintStageTimerContract;
};

/** Responsibilities: _project diagnostics dependencies_. **/
export type LintRunProjectAnalysisOptions = {
	readonly file_io: IOContract;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly text_files: TextFileDiscoveryContract;
	readonly unused_code: UnusedCodeScannerContract;
};

/** Responsibilities: _directory analysis inputs_. **/
export type DirectoryAnalysisData = {
	readonly files: string[];
	readonly class_counts: ReadonlyMap<string, readonly AstClassNode[]>;
	readonly source_asts: ReadonlyMap<string, NormalizedAstFile>;
};

/** Responsibilities: _directory diagnostic duplicate state_. **/
export type DirectoryDiagnosticDuplicateContext = {
	readonly diagnostic_root: string;
	readonly remaining_counts: Map<string, number>;
};

/** Responsibilities: _global analysis dependencies_. **/
export type GlobalAnalysisRunOptions = {
	stage: LintAnalysisStage;
	analysis_identity: ProjectAnalysisIdentityContract;
	path_adapter: NodePathAdapterProtocol;
	unique_token_adapter: NodeUniqueTokenAdapterProtocol;
	typescript_ast_adapters: TypeScriptAstAdapterDependencies;
	file_io: IOContract;
	import_index: PythonImportFileIndexContract;
	registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
};

export type ModuleApiDiagnosticGroup = {
	readonly first: ViolationContract;
	readonly locations: Set<string>;
};

/** Responsibilities: _module-name resolution state contract_. **/
export type ModuleNameResolution = {
	readonly matched: boolean;
	readonly name: string;
};
