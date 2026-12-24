import type { CallableCliProjectReportOutput, CliProjectResultContext } from "src/core/cli_types";
import type { CliReviewPublisherDependencies } from "src/core/cli_types";
import { CliArchitectureReview } from "src/core/support/cli/cli_architecture_review";
import { TaskRuleDocumentation } from "src/core/support/task/reporting/task_rule_documentation";
import { TaskReporting } from "src/core/support/task/reporting/workspace/reports/documents/task_reporting";
import type { IOContract } from "src/io/protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type {
	NodeCryptoAdapterProtocol,
	NodeRuntimeAdapterProtocol,
	NodeUniqueTokenAdapterProtocol,
} from "src/node_adapter_protocols";
import type { TaskReportingContract } from "src/task_protocols";
import type { CliOptions } from "src/task_types";

/** Responsibilities: _project review publication_, _task reporting construction_. **/
export class CliReviewPublisher {
	private readonly _file_io: IOContract;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _reporting_root: string;
	private readonly _crypto_adapter: NodeCryptoAdapterProtocol;
	private readonly _unique_token_adapter: NodeUniqueTokenAdapterProtocol;
	private readonly _node_runtime_adapter: NodeRuntimeAdapterProtocol;

	/** Responsibilities: _review publication dependencies_. **/
	public constructor(dependencies: CliReviewPublisherDependencies) {
		this._file_io = dependencies.file_io;
		this._path_adapter = dependencies.path_adapter;
		this._reporting_root = dependencies.reporting_root;
		this._crypto_adapter = dependencies.crypto_adapter;
		this._unique_token_adapter = dependencies.unique_token_adapter;
		this._node_runtime_adapter = dependencies.node_runtime_adapter;
	}

	/** Responsibilities: _task reporting construction_. **/
	public task_reporting(options: CliOptions): TaskReportingContract {
		return new TaskReporting(options.project.root, {
			file_io: this._file_io,
			documentation: new TaskRuleDocumentation(this._reporting_root, this._file_io, this._path_adapter),
			path_adapter: this._path_adapter,
			crypto_adapter: this._crypto_adapter,
			unique_token_adapter: this._unique_token_adapter,
			node_runtime_adapter: this._node_runtime_adapter,
			reporting_root: this._reporting_root,
		});
	}

	/** Responsibilities: _project review publication_. **/
	public async publish(
		context: CliProjectResultContext,
		report_outputs: CallableCliProjectReportOutput,
	): Promise<boolean> {
		const { options, stage_timer, report } = context;
		const task_reporting = this.task_reporting(options);
		const architecture_review = new CliArchitectureReview(task_reporting.review_operations(), stage_timer);
		const review_status = await architecture_review.status(options, report.report.violations);
		report_outputs({
			options,
			report: report.report,
			stage_timer,
			task_reporting,
			test_target_links: report.test_target_links,
			source_filter_check: report.source_filter_check,
		});
		return architecture_review.must_fail(review_status);
	}
}
