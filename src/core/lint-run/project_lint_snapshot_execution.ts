import type {
	ProjectLintExecutionOptions,
	ProjectLintSnapshotExecutionOptions,
	ProjectLintSnapshotExecutionContract,
	ProjectLintSnapshotRequest,
} from "src/core/lint-run/types";
import type { LintExecutionReport } from "src/runtime_types";
import { LintReportMode } from "src/lint_execution_types";

/** Responsibilities: _snapshot lint execution_, _input consistency_. **/
export class ProjectLintSnapshotExecution implements ProjectLintSnapshotExecutionContract {
	private readonly _execution_options: ProjectLintExecutionOptions;
	private readonly _request: ProjectLintSnapshotRequest;

	/** Responsibilities: _snapshot report creation_. **/
	private lint_report(): LintExecutionReport {
		const { options, stage_timer, lint_run_factory } = this._execution_options;
		const request = this._request;
		return stage_timer.measure("startup", () =>
			lint_run_factory.lint_report(
				{
					repo_root: options.project.root,
					ignored_directories: options.project.ignored_directories,
					stage_timer,
					inputs: request.inputs,
					source_texts: request.source_texts,
					configuration_snapshot_complete: request.configuration_snapshot_complete,
					entry_files: options.project.entry_files,
					project_analysis_enabled: request.mode === LintReportMode.IN_MEMORY_PROJECT,
					source_filters: {
						check_source_filters: options.source_filter.check_source_filters,
						apply_source_filters: request.apply_source_filters,
					},
					cache_miss_usage: options.task.cache_miss_usage,
				},
				request.mode,
			),
		);
	}

	/** Responsibilities: _source count consistency_. **/
	private validate_source_count(report: LintExecutionReport): void {
		const statistics = report.context.statistics();
		const { inputs } = this._request;
		const ignored_source_files = new Set(inputs.ignored_files);
		const expected_source_count = inputs.project_files.filter(
			(file) => !ignored_source_files.has(file),
		).length;
		if (statistics.source_records !== expected_source_count) {
			throw new Error(
				`Lint context and project inputs contain different file counts (${statistics.source_records} and ${expected_source_count}).`,
			);
		}
	}

	/** Responsibilities: _snapshot execution setup_. **/
	public constructor(options: ProjectLintSnapshotExecutionOptions) {
		this._execution_options = options.execution;
		this._request = options.request;
	}

	/** Responsibilities: _snapshot report execution_. **/
	public run(): LintExecutionReport {
		const report = this.lint_report();
		this.validate_source_count(report);
		return report;
	}
}
