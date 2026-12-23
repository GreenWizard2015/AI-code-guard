import { FileLintAnalysis } from "src/core/lint-analysis/file_lint_analysis";
import { FileLintAnalysisOptions } from "src/core/lint-analysis/file_lint_analysis_options";
import { GlobalAnalysisRun } from "src/core/lint-analysis/global_analysis_run";
import { LintRunProjectAnalysis } from "src/core/lint-analysis/lint_run_project_analysis";
import { ModuleApiDiagnosticAggregator } from "src/core/lint-analysis/module_api_diagnostic_aggregator";
import type { LintRunAnalysisOptions, LintRunAnalysisStageRequest } from "src/core/lint-analysis/types";
import type { IOContract } from "src/io/protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeUniqueTokenAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import type {
	LintAnalysisStage,
	LintRunResult,
	LintRunState,
} from "src/project_analysis_types";
import type { ViolationContract } from "src/reporting_protocols";
import type {
	LintRunAnalysisContract,
	ProjectAnalysisIdentityContract,
} from "src/runtime_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { PythonImportFileIndexContract } from "src/source_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _analysis orchestration_, _diagnostic collection_. **/
export class LintRunAnalysis implements LintRunAnalysisContract {
	private readonly _analysis_identity: ProjectAnalysisIdentityContract;
	private readonly _file_io: IOContract;
	private readonly _source_io: ProjectSourceIOContract;
	private readonly _registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	private readonly _import_index: PythonImportFileIndexContract;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _unique_token_adapter: NodeUniqueTokenAdapterProtocol;
	private readonly _typescript_ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _project_analysis: LintRunProjectAnalysis;

	/** Responsibilities: _diagnostic aggregation_. **/
	private assemble_result(violations: readonly ViolationContract[], files: string[]): LintRunResult {
		const module_api_diagnostics = new ModuleApiDiagnosticAggregator();
		for (const violation of violations) {
			module_api_diagnostics.append(violation);
		}
		return {
			files,
			violations: module_api_diagnostics.result(),
		};
	}

	/** Responsibilities: _file-level violations collection_. **/
	private collect_file(
		state: LintRunState,
		stage_timer: LintStageTimerContract,
		context_identity: string,
	): ViolationContract[] {
		const source_records = state.inventory.files.map((file) => state.context.source_record(file));
		const analysis_options = new FileLintAnalysisOptions({
			source: {
				state,
				source_records,
				source_relative_paths: new Map(
					source_records.map((record) => [record.absolute_path, record.relative_path] as const),
				),
				names: state.names,
				stage_timer,
			},
			execution: {
				analysis_identity: this._analysis_identity,
				context_identity,
				file_io: this._file_io,
				source_io: this._source_io,
				path_adapter: this._path_adapter,
				registry_constructor: this._registry_constructor,
				typescript_ast_adapters: this._typescript_ast_adapters,
				import_index: this._import_index,
			},
		});
		const analysis = new FileLintAnalysis(analysis_options);
		return analysis.collect();
	}

	/** Responsibilities: _global violations collection_. **/
	private collect_global(request: LintRunAnalysisStageRequest): ViolationContract[] {
		const analysis = new GlobalAnalysisRun({
			stage: request.stage,
			analysis_identity: this._analysis_identity,
			path_adapter: this._path_adapter,
			unique_token_adapter: this._unique_token_adapter,
			typescript_ast_adapters: this._typescript_ast_adapters,
			file_io: this._file_io,
			import_index: this._import_index,
			registry_constructor: this._registry_constructor,
		});
		return analysis.collect();
	}

	/** Responsibilities: _file diagnostics_, _directory diagnostics_. **/
	private collect_file_directory(
		state: LintRunState,
		timer: LintStageTimerContract,
		context_identity: string,
	): ViolationContract[] {
		const file_violations = timer.measure("file-analysis", () =>
			this.collect_file(state, timer, context_identity),
		);
		const directory_violations = this._project_analysis.collect_directory(state, timer);
		return [
			...this._project_analysis.without_duplicates(file_violations, directory_violations, state.repo_root),
			...directory_violations,
		];
	}

	/** Responsibilities: _global diagnostics_, _environment diagnostics_. **/
	private collect_global_environment(request: LintRunAnalysisStageRequest): ViolationContract[] {
		const stage = request.stage;
		const global_violations = stage.stage_timer.measure("global-analysis", () => this.collect_global(request));
		const environment_violations = this._project_analysis.collect_environment({
			environment_root: stage.state.repo_root,
			inventory: stage.state.inventory,
			project_context: stage.state.context,
			source_scanner: stage.state.project_scope.scanner(),
			cache: stage.state.cache,
			source_texts: stage.state.source_texts,
			timer: stage.stage_timer,
		});
		return [...global_violations, ...environment_violations];
	}

	/** Responsibilities: _analysis dependency initialization_. **/
	public constructor(options: LintRunAnalysisOptions) {
		this._analysis_identity = options.analysis_identity;
		this._file_io = options.file_io;
		this._source_io = options.source_io;
		this._import_index = options.python_import_index;
		this._registry_constructor = options.registry_constructor;
		this._path_adapter = options.path_adapter;
		this._unique_token_adapter = options.unique_token_adapter;
		this._typescript_ast_adapters = options.typescript_ast_adapters;
		this._project_analysis = new LintRunProjectAnalysis({
			file_io: options.file_io,
			path_adapter: options.path_adapter,
			text_files: options.text_files,
			unused_code: options.unused_code,
		});
	}

	/** Responsibilities: _analysis phase ordering_, _violation aggregation_. **/
	public collect(stage: LintAnalysisStage): LintRunResult {
		const stage_request: LintRunAnalysisStageRequest = { stage };
		return this.assemble_result(
			[
				...this.collect_file_directory(stage.state, stage.stage_timer, stage.context_identity),
				...this.collect_global_environment(stage_request),
			],
			stage.state.inventory.files,
		);
	}
}
