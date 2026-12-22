import type { AnalyzedCallable } from "src/analysis/metrics/types";
import type { SourceFileMapResolverCacheContract } from "src/core/project-source/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ProjectSourceAnalysisOptionsContract } from "src/project_analysis_types";
import type { LintProjectContextContract, LintStageTimerContract } from "src/shared_services_protocols";
import type { ProjectSourceScanContract } from "src/source_protocols";
import type { PythonImportFileIndexContract } from "src/source_protocols";
import type { PythonProjectImportContext } from "src/source_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _project callable analysis_, _shared parameter reporting_. **/
export type GlobalAnalysisCallableStagesOptions = {
	repo_root: string;
	project_files: readonly string[];
	project_type_names: ReadonlySet<string>;
	context: LintProjectContextContract;
	stage_timer: LintStageTimerContract;
	project_source_scanner: ProjectSourceScanContract;
	import_context: PythonProjectImportContext;
	source_map_cache: SourceFileMapResolverCacheContract;
	path_adapter: NodePathAdapterProtocol;
	typescript_ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _language-specific callable groups_. **/
export type GlobalAnalysisCallableGroups = AnalyzedCallable[][];

/** Responsibilities: _shared global analysis services_. **/
export type GlobalAnalysisStageServices = {
	readonly context: LintProjectContextContract;
	readonly stage_timer: LintStageTimerContract;
};

/** Responsibilities: _global analysis configuration_. **/
export type GlobalAnalysisStageOptions = {
	readonly repo_root: string;
	readonly reporting_root: string;
	readonly project_files: string[];
	readonly project_type_names: ReadonlySet<string>;
	readonly services: GlobalAnalysisStageServices;
	readonly entry_files: readonly string[];
	readonly project_scope: ProjectSourceAnalysisOptionsContract;
	readonly source_map_cache: SourceFileMapResolverCacheContract;
	readonly import_index: PythonImportFileIndexContract;
	readonly typescript_ast_adapters: TypeScriptAstAdapterDependencies;
};
