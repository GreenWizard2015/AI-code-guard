import { AI_CODE_GUARD_DIRECTORY } from "src/constants";
import type { CliLintReportRequest } from "src/core/cli_types";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import {
	FILTERED_ONLY_LABEL,
	FILTER_CHECK_SKIPPED_KIND,
	UNFILTERED_ONLY_LABEL,
} from "src/core/support/reporting/constants";
import { PerformanceReport } from "src/core/support/reporting/performance_report";
import { PERFORMANCE_DOCUMENT_NAME } from "src/core/support/task/constants";
import type { IOContract } from "src/io/protocols";
import type {
	FilterCheckStateValue,
	SourceFilterDiagnosticDifference,
	SourceFilterDiagnosticOutput,
} from "src/lint_execution_types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { LintRunResult } from "src/project_analysis_types";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { TaskReportingFormatContract } from "src/task_protocols";
import type { AgentPackageTaskReportingOptions, CliOptions, TaskReportingOptions } from "src/task_types";

/** Responsibilities: _lint results formatting_, _diagnostic and performance output_. **/
export class CliResultReporter {
	private readonly _task_reporting: TaskReportingFormatContract;
	private readonly _root: string;
	private readonly _file_io: IOContract;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _task options mapping_. **/
	private task_options(options: CliOptions): TaskReportingOptions {
		return {
			batch_size: options.task.batch_size,
			skip_review: options.review.skip_review,
		};
	}

	/** Responsibilities: _task report formatting dispatch_. **/
	private format_task_report(request: CliLintReportRequest, task_options: TaskReportingOptions): string {
		if (request.agent_package_mode.package_count === 0) {
			return this._task_reporting.format(request.report.violations, task_options);
		}
		const agent_options: AgentPackageTaskReportingOptions = {
			...task_options,
			agent_mode: {
				package_count: request.agent_package_mode.package_count,
				test_target_links: request.test_target_links,
				recommend_agents: request.agent_package_mode.recommend_agents,
			},
		};
		return this._task_reporting.format_agent_packages(request.report.violations, agent_options);
	}

	/** Responsibilities: _source selection summary_. **/
	private source_filter_summary(
		differences: readonly SourceFilterDiagnosticDifference[],
		files_checked: number,
	): string {
		if (files_checked === 0) {
			return "Source filter check failed: no TypeScript source files were selected.";
		}
		let file_label = "files";
		if (files_checked === 1) {
			file_label = "file";
		}
		if (differences.length === 0) {
			return `Source filter check: diagnostics match across ${files_checked} ${file_label}.`;
		}
		return `Source filter check: ${differences.length} diagnostic differences across ${files_checked} ${file_label}.`;
	}

	/** Responsibilities: _source diagnostic differences_. **/
	private source_filter_details(differences: readonly SourceFilterDiagnosticDifference[]): string[] {
		const lines: string[] = [];
		for (const difference of differences) {
			const { violation } = difference;
			let filter_state = FILTERED_ONLY_LABEL;
			if (difference.kind === "unfiltered-only") {
				filter_state = UNFILTERED_ONLY_LABEL;
			}
			lines.push(
				`  ${violation.file()}:${violation.line()} ${violation.rule_id()} (${filter_state}): ${violation.message()}`,
			);
		}
		return lines;
	}

	/** Responsibilities: _task reporting initialization_. **/
	public constructor(
		task_reporting: TaskReportingFormatContract,
		root: string,
		file_io: IOContract,
		path_adapter: NodePathAdapterProtocol,
	) {
		this._task_reporting = task_reporting;
		this._root = path_adapter.resolve(root);
		this._file_io = file_io;
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _lint diagnostic output_. **/
	public report_lint(request: CliLintReportRequest): void {
		const console_adapter = new NodeRuntimeAdapter();
		const output = this.format_task_report(request, this.task_options(request.options));
		if (request.report.violations.length > 0) {
			console_adapter.warn(output);
			return;
		}
		console_adapter.log(output);
	}

	/** Responsibilities: _diagnostic difference output_. **/
	public report_filter_check(filter_check: FilterCheckStateValue): void {
		const console_adapter = new NodeRuntimeAdapter();
		if (filter_check.kind === FILTER_CHECK_SKIPPED_KIND) {
			return;
		}
		const output = this.filter_difference_output(filter_check);
		if (output.error) {
			console_adapter.error(output.summary);
		} else {
			console_adapter.log(output.summary);
		}
		for (const detail of output.details) {
			console_adapter.error(detail);
		}
	}

	/** Responsibilities: _diagnostic difference presentation_. **/
	public filter_difference_output(filter_check: FilterCheckStateValue): SourceFilterDiagnosticOutput {
		const { differences, files_checked } = filter_check;
		const summary = this.source_filter_summary(differences, files_checked);
		let details: string[] = [];
		if (files_checked > 0 && differences.length > 0) {
			details = this.source_filter_details(differences);
		}
		const error = files_checked === 0 || differences.length > 0;
		return { summary, details, error };
	}

	/** Responsibilities: _performance document output_. **/
	public report_performance(report: LintRunResult, options: CliOptions, stage_timer: LintStageTimerContract): void {
		const performance_report = new PerformanceReport({
			root: options.project.root,
			files: report.files,
			durations: stage_timer.durations(),
			cache_statistics: stage_timer.cache_statistics(),
		});
		const file = this._path_adapter.join(this._root, AI_CODE_GUARD_DIRECTORY, PERFORMANCE_DOCUMENT_NAME);
		const content = performance_report.performance_document();
		let performance_output = content;
		if (!content.endsWith("\n")) {
			performance_output = `${content}\n`;
		}
		this._file_io.create_directory(this._path_adapter.dirname(file));
		this._file_io.file(file).write_text(performance_output);
	}
}
