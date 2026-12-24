import { EMPTY_SOURCE_TEXTS, NODE_ENV_VARIABLE } from "src/core/constants";
import { ProjectLintCacheExecution } from "src/core/lint-run/project_lint_cache_execution";
import { ProjectLintSnapshotExecution } from "src/core/lint-run/project_lint_snapshot_execution";
import { ProjectSourceFilterCheck } from "src/core/lint-run/project_source_filter_check";
import type {
	ProjectLintExecutionContract,
	ProjectLintExecutionOptions,
	ProjectLintExecutionResult,
} from "src/core/lint-run/types";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import type { FilterCheckStateContract } from "src/lint_execution_types";
import { LintReportMode } from "src/lint_execution_types";
import { ProjectTestTargetImportPaths } from "src/linting/test-target-imports/project_test_target_import_paths";
import type { LintInputFiles } from "src/project_analysis_types";
import type { ViolationContract } from "src/reporting_protocols";
import type { LintExecutionReport } from "src/runtime_types";
import type { TestTargetLink } from "src/task_types";

/** Responsibilities: _project lint execution_, _execution mode selection_. **/
export class ProjectLintExecution implements ProjectLintExecutionContract {
	private readonly _options: ProjectLintExecutionOptions;
	private readonly _project_root: string;

	/** Responsibilities: _direct test link collection_. **/
	private direct_links(context_report: LintExecutionReport): TestTargetLink[] {
		const { options } = this._options;
		if (options.task.agent_mode.package_count === 0) {
			return [];
		}
		const path_adapter = this._options.project_context_adapters.node_path_adapter;
		const import_paths = new ProjectTestTargetImportPaths({
			root: this._project_root,
			context: context_report.context,
			map_cache: new SourceFileMapCache(),
			import_index: new PythonImportFileIndex(path_adapter),
			path_adapter,
			ast_adapters: this._options.typescript_ast_adapters,
		});
		return import_paths.test_target_links();
	}

	/** Responsibilities: _input scope policy_. **/
	private source_filter_state(
		input_snapshot: LintInputFiles,
		filtered_execution: LintExecutionReport,
		check_enabled: boolean,
		mode: LintReportMode,
	): FilterCheckStateContract {
		let unfiltered_violations: readonly ViolationContract[] = [];
		if (check_enabled) {
			const snapshot = new ProjectLintSnapshotExecution({
				execution: this._options,
				request: {
					inputs: input_snapshot,
					source_texts: EMPTY_SOURCE_TEXTS,
					configuration_snapshot_complete: false,
					apply_source_filters: false,
					mode,
				},
			});
			const unfiltered_execution = snapshot.run();
			unfiltered_violations = unfiltered_execution.report.violations;
		}
		return new ProjectSourceFilterCheck(
			check_enabled,
			filtered_execution.report.violations,
			unfiltered_violations,
			input_snapshot.files,
			this._options.project_context_adapters.node_path_adapter,
		);
	}

	/** Responsibilities: _direct result assembly_. **/
	private direct_result(inputs: LintInputFiles, mode: LintReportMode): ProjectLintExecutionResult {
		const { options } = this._options;
		const snapshot = new ProjectLintSnapshotExecution({
			execution: this._options,
			request: {
				inputs,
				source_texts: EMPTY_SOURCE_TEXTS,
				configuration_snapshot_complete: false,
				apply_source_filters: true,
				mode,
			},
		});
		const execution = snapshot.run();
		const check_source_filters = options.source_filter.check_source_filters;
		const test_target_links = this.direct_links(execution);
		return {
			report: execution.report,
			test_target_links,
			source_filter_check: this.source_filter_state(inputs, execution, check_source_filters, mode),
		};
	}

	/** Responsibilities: _direct project execution_. **/
	private run_direct(): ProjectLintExecutionResult {
		const { options, stage_timer, lint_run_factory } = this._options;
		const inputs = stage_timer.measure("startup.file-discovery", () =>
			lint_run_factory.input_files(options.project.root, options.project.ignored_directories),
		);
		return this.direct_result(inputs, LintReportMode.PROJECT);
	}

	/** Responsibilities: _project execution initialization_. **/
	public constructor(options: ProjectLintExecutionOptions) {
		this._options = options;
		this._project_root = options.options.project.root;
	}

	/** Responsibilities: _cache-aware project analysis_. **/
	public run(): ProjectLintExecutionResult {
		const node_process_adapter = new NodeRuntimeAdapter();
		const { options } = this._options;
		const review_requested = options.review.review_agent !== "none";
		const process_environment = node_process_adapter.environment();
		const test_run = process_environment[NODE_ENV_VARIABLE] === "test";
		const should_run_directly = review_requested || test_run || options.source_filter.check_source_filters;
		if (should_run_directly) {
			const allowed_misses = options.task.cache_miss_usage;
			if (allowed_misses < 101) {
				throw new Error("--cache-miss-usage requires a regular full-project cache lookup.");
			}
			return this.run_direct();
		}
		const cache_execution = new ProjectLintCacheExecution(this._options);
		return cache_execution.run();
	}
}
