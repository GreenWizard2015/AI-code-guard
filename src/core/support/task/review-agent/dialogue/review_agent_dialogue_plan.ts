import { REVIEW_FINDING_TARGET } from "src/constants";
import { MathAdapter } from "src/core/math_adapter";
import { MarkdownTemplate } from "src/core/support/task/markdown_template";
import { ON_REVIEW_DOCUMENT } from "src/core/support/task/review-agent/constants";
import type {
	ReviewAgentCatalogContract,
	ReviewAgentFilesContract,
} from "src/core/support/task/review-agent/protocols";
import type { ReviewAgentDialogueOptions } from "src/core/support/task/review-agent/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ReviewAgentHookConfiguration, ReviewAgentRequest as ReviewRequest } from "src/task_review_types";

/** Responsibilities: _review request construction_, _review size feedback_. **/
export class ReviewAgentDialoguePlan {
	private readonly _root: string;
	private readonly _review_root: string;
	private readonly _instruction: string;
	private readonly _hook_file: string;
	private readonly _hook_command: string;
	private readonly _review_stage: string;
	private readonly _review_prefix: string;
	private readonly _review_stage_plan: string;
	private readonly _review_start_ms: number;
	private readonly _review_documents: ReviewAgentFilesContract;
	private readonly _agent_catalog: ReviewAgentCatalogContract;
	private readonly _progress_template: MarkdownTemplate;

	/** Responsibilities: _review progress prompt construction_. **/
	private progress_prompt(prompt: string): string {
		const math_adapter = new MathAdapter();
		const progress = this._progress_template.render(
			"{N}",
			String(math_adapter.max(0, REVIEW_FINDING_TARGET - this._review_documents.current_review_notes().length)),
		);
		if (prompt.length > 0) {
			return `${progress}\n\n${prompt}`;
		}
		return progress;
	}

	/** Responsibilities: _review hook request construction_. **/
	private hook_request(): ReviewAgentHookConfiguration {
		return {
			hook_file: this._hook_file,
			hook_command: this._hook_command,
			review_prefix: this._review_prefix,
			review_start_ms: this._review_start_ms,
		};
	}

	/** Responsibilities: _review request construction_. **/
	private base_request(prompt = ""): ReviewRequest {
		return {
			root: this._root,
			instruction: this._instruction,
			review_root: this._review_root,
			hook: this.hook_request(),
			review_stage: this._review_stage,
			review_stage_plan: this._review_stage_plan,
			open_review_files: this._review_documents.review_notes(),
			prompt: this.progress_prompt(prompt),
		};
	}

	/** Responsibilities: _review dialogue plan initialization_. **/
	public constructor(options: ReviewAgentDialogueOptions, path_adapter: NodePathAdapterProtocol) {
		this._root = options.execution.root;
		this._review_root = options.execution.review_root;
		this._instruction = options.execution.instruction;
		this._hook_file = options.execution.hook_file;
		this._hook_command = options.execution.hook_command;
		this._review_stage = options.stage.review_stage;
		this._review_prefix = options.stage.review_prefix;
		this._review_stage_plan = options.stage.review_stage_plan;
		this._review_start_ms = options.stage.review_start_ms;
		this._review_documents = options.collaborators.review_documents;
		this._agent_catalog = options.collaborators.agent_catalog;
		this._progress_template = new MarkdownTemplate(
			path_adapter.join(options.reporting_root, "docs", "agent", ON_REVIEW_DOCUMENT),
			options.collaborators.io,
		);
	}

	/** Responsibilities: _initial review prompt construction_. **/
	public initial_request(prompt: string): ReviewRequest {
		const request = this.base_request(prompt);
		const template_prompt = this._agent_catalog.prompt({ prompt_request: request });
		const agent_prompt = [template_prompt, request.prompt].filter((item) => item.length > 0).join("\n\n");
		return { ...request, prompt: agent_prompt };
	}

	/** Responsibilities: _review size feedback construction_. **/
	public size_feedback(feedback: readonly string[]): string {
		const lines = [
			"Before ending the initial architecture-review dialogue, correct the review files listed below.",
			...feedback,
			"Re-read the affected files after editing and return the paths of every review file that remains.",
		];
		return lines.join("\n");
	}
}
