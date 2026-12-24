import { AI_CODE_GUARD_DIRECTORY, REVIEW_STAGES } from "src/constants";
import { NodeProcessSignal } from "src/core/support/task/node_process_signal";
import { ReviewAgentDebugLog } from "src/core/support/task/reporting/workspace/review/review_agent_debug_log";
import { TaskReviewAgentBatch } from "src/core/support/task/reporting/workspace/review/task_review_agent_batch";
import { TaskReviewDocumentation } from "src/core/support/task/reporting/workspace/review/task_review_documentation";
import { REVIEW_NO_AGENT_MESSAGE } from "src/core/support/task/review-agent/constants";
import type {
	ReviewAgentDebugLogContract,
	ReviewAgentFilesContract,
	ReviewStateIdentityContract,
} from "src/core/support/task/review-agent/protocols";
import type { ReviewAgentRuntimeAdapterProtocol } from "src/core/support/task/review-agent/protocols";
import { ReviewRunLock } from "src/core/support/task/review-agent/recovery/review_run_lock";
import { ReviewStateIdentity } from "src/core/support/task/review-agent/recovery/review_state_identity";
import { ReviewAgentFiles } from "src/core/support/task/review-agent/review_agent_files";
import type { TaskReviewAgentOptions } from "src/core/support/task/review-agent/types";
import { BoundaryFailureClassifier } from "src/io/boundary_failure_classifier";
import { SYSTEM_FAILURE_CODES } from "src/io/constants";
import type { TaskReviewAgentContract } from "src/task_protocols";
import type {
	ReviewAgentName,
	ReviewAgentPreparedRun,
	ReviewAgentSelection,
	TaskReviewRunResult,
} from "src/task_review_types";
import type { ReviewAgentRunOptions } from "src/task_types";

/** Responsibilities: _architecture review-agent lifecycle_, _completion-file writing_. **/
export class TaskReviewAgent implements TaskReviewAgentContract {
	private readonly _review_documents: ReviewAgentFilesContract;
	private readonly _review_identity: ReviewStateIdentityContract;
	private readonly _debug_log: ReviewAgentDebugLogContract;
	private readonly _stage_batch: TaskReviewAgentBatch;
	private readonly _run_lock: ReviewRunLock;
	private readonly _runtime_adapter: ReviewAgentRuntimeAdapterProtocol;

	/** Responsibilities: _review completion certification_, _source identity validation_. **/
	private complete_review(
		reviewed_identity: string,
		all_stages_selected: boolean,
		stop_result: TaskReviewRunResult,
	): TaskReviewRunResult {
		if (stop_result.provider === "none" || this._review_documents.review_notes().length > 0) {
			return stop_result;
		}
		if (!all_stages_selected) {
			return stop_result;
		}
		if (!this._review_identity.matches(reviewed_identity)) {
			const message = "Project source changed during architecture review";
			this._review_documents.write_failure(message);
			return { provider: "none", message };
		}
		this._review_documents.write_completion(reviewed_identity);
		return stop_result;
	}

	/** Responsibilities: _review-run preparation_. **/
	private prepare_review_run(review_stages: readonly string[]): ReviewAgentPreparedRun {
		this._debug_log.clear();
		this._review_documents.reset();
		const identity = this._review_identity.value();
		const stages = this._stage_batch.selected_review_stages(review_stages);
		return { identity, stages, review_start_ms: this._runtime_adapter.now_ms() };
	}

	/** Responsibilities: _parallel review execution_. **/
	private async run_locked_parallel(
		selection: ReviewAgentName,
		options: ReviewAgentRunOptions,
	): Promise<TaskReviewRunResult> {
		if (this.findings_present() && !options.force_review) {
			return { provider: "none", message: "Existing review findings require attention." };
		}
		const prepared = this.prepare_review_run(options.review_stages);
		const results = await this._stage_batch.run_stages_parallel({
			selection,
			stages: prepared.stages,
			review_start_ms: prepared.review_start_ms,
		});
		const failed = results.find((result) => result.provider === "none");
		if (failed !== undefined) {
			return failed;
		}
		return this.complete_review(prepared.identity, prepared.stages.length === REVIEW_STAGES.length, {
			provider: selection,
			message: "Architecture review completed.",
		});
	}

	/** Responsibilities: _review-agent initialization_. **/
	public constructor(options: TaskReviewAgentOptions) {
		const node_process_adapter = options.node_runtime_adapter;
		const root = options.path_adapter.resolve(options.root);
		const review_root = options.path_adapter.join(root, AI_CODE_GUARD_DIRECTORY, "review");
		const documentation = new TaskReviewDocumentation(
			options.reporting_root,
			options.identity.file_io,
			options.path_adapter,
		);
		documentation.validate_review_documents();
		const review_documents = new ReviewAgentFiles(
			review_root,
			options.identity.file_io,
			"",
			Number.NEGATIVE_INFINITY,
			options.path_adapter,
		);
		this._review_documents = review_documents;
		const crypto_adapter = options.identity.crypto_adapter;
		this._review_identity = new ReviewStateIdentity(
			root,
			options.identity.file_io,
			options.path_adapter,
			crypto_adapter,
		);
		this._debug_log = new ReviewAgentDebugLog(
			options.path_adapter.join(root, AI_CODE_GUARD_DIRECTORY),
			options.identity.file_io,
			options.path_adapter,
		);
		this._stage_batch = new TaskReviewAgentBatch({
			reporting_root: options.reporting_root,
			path_adapter: options.path_adapter,
			execution: {
				root,
				review_root,
				instruction: documentation.agent_instruction(review_root),
				hook_file: options.hook_file,
				hook_command: options.hook_command,
			},
			collaborators: {
				boundary_failures: new BoundaryFailureClassifier(SYSTEM_FAILURE_CODES),
				review_documents,
				debug_log: this._debug_log,
				agent_catalog: options.agent_catalog,
				hooks: options.hooks,
				file_io: options.identity.file_io,
			},
		});
		this._run_lock = new ReviewRunLock({
			root: root,
			file_io: options.identity.file_io,
			process_signal: new NodeProcessSignal(
				node_process_adapter,
				options.identity.file_io,
				node_process_adapter.platform(),
			),
			path_adapter: options.path_adapter,
			crypto_adapter: crypto_adapter,
			unique_token_adapter: options.identity.unique_token_adapter,
		});
		this._runtime_adapter = options.runtime.adapter;
	}

	/** Responsibilities: _architecture findings_. **/
	public findings_present(): boolean {
		return this._review_documents.review_notes().length > 0;
	}

	/** Responsibilities: _five concurrent review-agent stages_. **/
	public async run_parallel(
		selection: ReviewAgentSelection,
		options: ReviewAgentRunOptions,
	): Promise<TaskReviewRunResult> {
		if (selection === "none") {
			return { provider: "none", message: REVIEW_NO_AGENT_MESSAGE };
		}
		if (!this._run_lock.try_acquire()) {
			return { provider: "none", message: "Another architecture review process owns the project lock." };
		}
		try {
			return await this.run_locked_parallel(selection, options);
		} finally {
			this._run_lock.release();
		}
	}
}
