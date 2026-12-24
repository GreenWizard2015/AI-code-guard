import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { LintProjectContextCreator } from "src/core/project-context/lint_project_context_creator";
import { LintRunProjectSourceScope } from "src/core/project-context/lint_run_project_source_scope";
import type {
	LintRunProjectState,
	LintRunStateAnalysisDependencies,
	LintRunStateContextContract,
	LintRunStateContextOptions,
	LintRunStateSelectionDependencies,
	LintRunStateSourceDependencies,
} from "src/core/project-context/types";
import { ProjectSourceScanner } from "src/core/project-source/project_source_scanner";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { ProjectNameRegistry } from "src/core/support/project_name_registry";
import { LintReportMode } from "src/lint_execution_types";
import type { LintReportOptions } from "src/lint_execution_types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type {
	LintProjectContextRequest,
	LintRunCacheState,
	LintRunInventory,
	LintRunState,
	ProjectNameContext,
	ProjectNames,
	ProjectSourceAnalysisOptionsContract,
} from "src/project_analysis_types";
import type { LintProjectContextContract } from "src/shared_services_protocols";
import type { LintInputFileSelectorContract, ProjectSourceScanContract } from "src/source_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _lint report state_, _project analysis context_. **/
export class LintRunStateContext implements LintRunStateContextContract {
	private readonly _options: LintRunStateContextOptions;
	private readonly _report: LintReportOptions;
	private readonly _selection_dependencies: LintRunStateSelectionDependencies;
	private readonly _analysis_dependencies: LintRunStateAnalysisDependencies;
	private readonly _source_dependencies: LintRunStateSourceDependencies;
	private readonly _input_file_selector: LintInputFileSelectorContract;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _typescript_ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _project inventory_. **/
	private project_inventory(): LintRunInventory {
		const report = this._options.report;
		const project_files = report.stage_timer.measure("startup.project-file-discovery", () => [
			...report.inputs.project_files,
		]);
		const ignored_directories = this._input_file_selector.ignored_directories(
			report.repo_root,
			report.ignored_directories,
		);
		return {
			files: report.inputs.files.filter((file) => !report.inputs.ignored_files.includes(file)),
			entry_files: [...report.entry_files],
			ignored_files: new Set(report.inputs.ignored_files),
			ignored_directories,
			project_files,
			markdown_files: report.inputs.markdown_files,
		};
	}

	/** Responsibilities: _project names_. **/
	private project_names(input: ProjectNameContext): ProjectNames {
		const report = this._options.report;
		return report.stage_timer.measure("startup.project-names", () => {
			const registry = new ProjectNameRegistry(input, this._path_adapter);
			return registry.names();
		});
	}

	/** Responsibilities: _source analysis scope_. **/
	private project_scanner(
		context: LintProjectContextContract,
		entry_files: readonly string[],
	): ProjectSourceScanContract {
		return new ProjectSourceScanner(
			this._report.repo_root,
			{
				reporting_root: this._selection_dependencies.reporting_root,
				context_state: { available: true, value: context },
				entry_files: [...entry_files],
				path_adapter: this._path_adapter,
				typescript_ast_adapters: this._typescript_ast_adapters,
			},
			new SourceFileMapCache(),
			this._source_dependencies.python_import_index,
			this._source_dependencies.worker_url_paths,
		);
	}

	/** Responsibilities: _source analysis scope_. **/
	private project_scope(input: LintRunProjectState): ProjectSourceAnalysisOptionsContract {
		const scanner = this.project_scanner(input.context, input.inventory.entry_files);
		const scope = new LintRunProjectSourceScope({
			root: this._report.repo_root,
			path_adapter: this._path_adapter,
			project_files: input.inventory.project_files,
			context: input.context,
			ignored_files: input.inventory.ignored_files,
			scanner,
			file_io: this._source_dependencies.file_io,
			directory_files: {
				virtual_project: this._options.mode === LintReportMode.IN_MEMORY_PROJECT,
				files: input.inventory.files,
			},
			project_rule_snapshots: [],
		});
		return scope.project_analysis();
	}

	/** Responsibilities: _lint cache policy_. **/
	private cache_state(): LintRunCacheState {
		return {
			global_enabled: this._options.mode === LintReportMode.PROJECT,
			project_analysis_rules: this._report.project_analysis_enabled,
			virtual_project: this._options.mode === LintReportMode.IN_MEMORY_PROJECT,
			cache_miss_usage: this._report.cache_miss_usage,
		};
	}

	/** Responsibilities: _lint state field assembly_. **/
	private state_fields(input: LintRunProjectState, project_names: ProjectNames): LintRunState {
		return {
			repo_root: this._report.repo_root,
			ignore_files: [...this._report.inputs.ignore_files],
			inventory: input.inventory,
			names: project_names,
			context: input.context,
			project_scope: this.project_scope(input),
			source_texts: this._report.source_texts,
			cache: this.cache_state(),
			check_source_filters: this._report.source_filters.check_source_filters,
			apply_source_filters: this._report.source_filters.apply_source_filters,
		};
	}

	/** Responsibilities: _state assembly dependency initialization_. **/
	public constructor(options: LintRunStateContextOptions) {
		this._options = options;
		this._report = options.report;
		this._selection_dependencies = options.dependencies.selection;
		this._analysis_dependencies = options.dependencies.analysis;
		this._source_dependencies = options.dependencies.sources;
		this._input_file_selector = this._selection_dependencies.input_file_selector;
		this._path_adapter = this._analysis_dependencies.project_context_adapters.node_path_adapter;
		this._typescript_ast_adapters = this._analysis_dependencies.project_context_adapters.typescript_ast_adapters;
	}

	/** Responsibilities: _project context creation_. **/
	public project_context(project_files: string[]): LintProjectContextContract {
		const report = this._options.report;
		const request: LintProjectContextRequest = {
			repo_root: report.repo_root,
			project_files,
			ignore_files: report.inputs.ignore_files,
			stage_timer: report.stage_timer,
			source_texts: report.source_texts,
			in_memory: this._options.mode === LintReportMode.IN_MEMORY_PROJECT,
			configuration_snapshot_complete: report.configuration_snapshot_complete,
		};
		const creator = new LintProjectContextCreator({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			python_ast_parser: this._analysis_dependencies.python_parser,
			analysis_identity: this._analysis_dependencies.analysis_identity,
			project_context_adapters: this._analysis_dependencies.project_context_adapters,
			type_node_adapter: this._typescript_ast_adapters.module_analysis.type_nodes,
			source_io: this._source_dependencies.source_io,
			file_io: this._source_dependencies.file_io,
			ts_source_cache: this._analysis_dependencies.ts_source_cache,
			map_cache: new SourceFileMapCache(),
			registry_constructor: this._analysis_dependencies.registry_constructor,
		});
		return report.stage_timer.measure("startup.project-context", () => creator.lint_context(creator.snapshot(request)));
	}

	/** Responsibilities: _normalization lint state assembly_. **/
	public state(): LintRunState {
		const inventory = this.project_inventory();
		const context = this.project_context(inventory.project_files);
		const project_names = this.project_names({
			repo_root: this._options.report.repo_root,
			project_files: inventory.project_files,
			context,
		});
		return this.state_fields({ inventory, context }, project_names);
	}
}
