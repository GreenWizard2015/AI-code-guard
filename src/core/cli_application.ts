import { CliReviewPublisher } from "src/core/cli_review_publisher";
import type {
	CallableCliProjectReview,
	CliApplicationRuntimeDependencies,
	CliLintReportRequest,
	CliProjectReportContext,
	CliProjectResultContext,
	CliProjectRunContext,
	CliProjectRunnerContract,
} from "src/core/cli_types";
import { PATH_ENV_VARIABLE } from "src/core/constants";
import { ProjectLintExecution } from "src/core/lint-run/project_lint_execution";
import type { ProjectLintExecutionContract } from "src/core/lint-run/types";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { CliResultReporter } from "src/core/support/reporting/cli_result_reporter";
import { FILTER_CHECK_SKIPPED_KIND } from "src/core/support/reporting/constants";
import { ReportStatus } from "src/core/support/reporting/report_status";
import type { IOContract } from "src/io/protocols";
import { ProjectAnalysisIdentity } from "src/project_analysis_identity";
import type { LintRunRuntimeContract } from "src/runtime_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { ProjectSourceOverlayIOContract } from "src/source_protocols";
import type { CliOptions, LintExitStatus } from "src/task_types";

/** Responsibilities: _CLI option parsing_, _project lint execution_. **/
export class CliApplication implements CliProjectRunnerContract {
	private readonly _lint_run_configuration: LintRunRuntimeContract;
	private readonly _file_io: IOContract;
	private readonly _source_io: ProjectSourceOverlayIOContract;
	private readonly _analysis_identity: ProjectAnalysisIdentity;
	private readonly _dependencies: CliApplicationRuntimeDependencies;

	/** Responsibilities: _lint and review evaluation_. **/
	private async project_result_status(
		context: CliProjectResultContext,
		publish_review: CallableCliProjectReview,
	): Promise<LintExitStatus> {
		const { stage_timer, report } = context;
		const report_status = new ReportStatus(report.report.violations);
		const lint_failed = stage_timer.measure("process-result", () => report_status.failed());
		const review_failed = await publish_review(context);
		const filter_check = report.source_filter_check.value();
		const filter_check_failed =
			filter_check.kind !== FILTER_CHECK_SKIPPED_KIND &&
			(filter_check.files_checked === 0 || filter_check.differences.length > 0);
		return { lint_failed: lint_failed || filter_check_failed, review_failed, termination: { kind: "normal", code: 0 } };
	}

	/** Responsibilities: _project lint setup_. **/
	private project_execution(run_context: CliProjectRunContext): ProjectLintExecutionContract {
		const { options, stage_timer } = run_context;
		return new ProjectLintExecution({
			lint_run_factory: this._lint_run_configuration,
			file_io: this._file_io,
			source_io: this._source_io,
			analysis_identity: this._analysis_identity,
			project_context_adapters: this._dependencies.project_context_adapters,
			typescript_ast_adapters: this._dependencies.project_context_adapters.typescript_ast_adapters,
			options,
			stage_timer,
		});
	}

	/** Responsibilities: _review result publication_. **/
	private report_review_selection(result_context: CliProjectResultContext): Promise<LintExitStatus> {
		const review_publisher = new CliReviewPublisher({
			file_io: this._file_io,
			path_adapter: this._dependencies.project_context_adapters.node_path_adapter,
			reporting_root: this._dependencies.reporting_root,
			crypto_adapter: this._dependencies.project_context_adapters.node_crypto_adapter,
			unique_token_adapter: this._dependencies.project_context_adapters.unique_token_adapter,
			node_runtime_adapter: this._dependencies.node_runtime_adapter,
		});
		return this.project_result_status(result_context, (context) =>
			review_publisher.publish(context, (report_context) => this.report_project_outputs(report_context)),
		);
	}

	/** Responsibilities: _CLI initialization_, _reporting dependencies_. **/
	public constructor(
		file_io: IOContract,
		source_io: ProjectSourceOverlayIOContract,
		dependencies: CliApplicationRuntimeDependencies,
	) {
		this._file_io = file_io;
		this._source_io = source_io;
		const process_environment = dependencies.node_runtime_adapter.environment();
		const runtime_search_path = process_environment[PATH_ENV_VARIABLE] ?? "";
		const project_context_adapters = {
			...dependencies.project_context_adapters,
			node_runtime_adapter: dependencies.node_runtime_adapter,
		};
		this._analysis_identity = new ProjectAnalysisIdentity(
			file_io,
			project_context_adapters.node_crypto_adapter,
			project_context_adapters.node_path_adapter,
			dependencies.reporting_root,
			runtime_search_path,
		);
		this._dependencies = { ...dependencies, project_context_adapters };
		const lint_run_configuration = new LintRunConfiguration({
			source_io,
			file_io,
			ts_source_cache: dependencies.ts_source_cache,
			python_import_index: dependencies.python_import_index,
			worker_url_paths: dependencies.worker_url_paths,
			project_context_adapters,
			reporting_root: dependencies.reporting_root,
		});
		lint_run_configuration.configure_process_launcher(dependencies.python_process_launcher);
		lint_run_configuration.active_worker_session();
		this._lint_run_configuration = lint_run_configuration;
	}

	/** Responsibilities: _project lint execution_, _report and status publication_. **/
	public async run_project(options: CliOptions, stage_timer: LintStageTimerContract): Promise<LintExitStatus> {
		const run_context: CliProjectRunContext = { options, stage_timer };
		try {
			const execution = await this.project_execution(run_context).run();
			return await this.report_review_selection({ ...run_context, report: execution });
		} finally {
			await this._lint_run_configuration.close_worker_session();
		}
	}

	/** Responsibilities: _project output reporting_. **/
	public report_project_outputs(report_context: CliProjectReportContext): void {
		const { options, report, stage_timer, task_reporting, test_target_links } = report_context;
		const result_reporter = new CliResultReporter(
			task_reporting,
			options.project.root,
			this._file_io,
			this._dependencies.project_context_adapters.node_path_adapter,
		);
		const lint_request: CliLintReportRequest = {
			report,
			options,
			test_target_links,
			agent_package_mode: {
				package_count: options.task.agent_mode.package_count,
				recommend_agents: options.task.agent_mode.recommend_agents,
			},
		};
		result_reporter.report_lint(lint_request);
		result_reporter.report_filter_check(report_context.source_filter_check.value());
		result_reporter.report_performance(report, options, stage_timer);
	}
}
