import { REMOVED_SKIP_REVIEW_MESSAGE, REVIEW_STAGES, SKIP_REVIEW_OPTION } from "src/constants";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { CliOptionApplicationContract, CliOptionApplicationInput } from "src/task_protocols";
import type { CliProjectOptions, CliReviewOptions, CliSourceFilterOptions, CliTaskOptions } from "src/task_types";

/** Responsibilities: _CLI option dispatch_, _CLI state update_. **/
export class CliOptionApplication implements CliOptionApplicationContract {
	private readonly option_prefix = "--";
	private readonly _project_options: CliProjectOptions;
	private readonly _review_options: CliReviewOptions;
	private readonly _task_options: CliTaskOptions;
	private readonly _source_filter_options: CliSourceFilterOptions;
	private readonly _option: string;
	private readonly _next_value: string;
	private readonly _has_next_value: boolean;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _directory CLI option application_. **/
	private apply_directory_option(): boolean {
		const node_process_adapter = new NodeRuntimeAdapter();
		if (this._option === `${this.option_prefix}ignore-dir`) {
			this._project_options.ignored_directories.push(this._next_value);
			return true;
		}
		if (this._option === `${this.option_prefix}entry-file`) {
			this._project_options.entry_files.push(this._next_value.replaceAll("\\", "/"));
			return true;
		}
		if (this._option === `${this.option_prefix}root`) {
			this._project_options.root = this._path_adapter.resolve(
				node_process_adapter.working_directory(),
				this._next_value,
			);
			return true;
		}
		return false;
	}

	/** Responsibilities: _batch size validation_. **/
	private apply_batch_size(): boolean {
		if (this._option !== `${this.option_prefix}batch-size`) {
			return false;
		}
		const batch_size = Number(this._next_value);
		if (!Number.isInteger(batch_size) || batch_size < 1) {
			throw new Error(`Invalid --batch-size value: ${this._next_value}`);
		}
		this._task_options.batch_size = batch_size;
		return true;
	}

	/** Responsibilities: _cache miss limit application_. **/
	private apply_miss_limit(): boolean {
		if (this._option !== `${this.option_prefix}cache-miss-usage`) {
			return false;
		}
		const allowed_misses = Number(this._next_value);
		const invalid_integer = !Number.isInteger(allowed_misses);
		const invalid_range = allowed_misses < 0 || allowed_misses > 101;
		if (invalid_integer || invalid_range) {
			throw new Error(`Invalid --cache-miss-usage value: ${this._next_value}`);
		}
		this._task_options.cache_miss_usage = allowed_misses;
		return true;
	}

	/** Responsibilities: _agent count validation_. **/
	private apply_agents(): boolean {
		if (this._option !== `${this.option_prefix}agents`) {
			return false;
		}
		const agents = Number(this._next_value);
		const valid_agents = Number.isInteger(agents) && agents >= 1;
		if (!this._has_next_value || !valid_agents) {
			throw new Error(`Invalid --agents value: ${this._next_value}`);
		}
		this._task_options.agent_mode = { package_count: agents, test_target_links: [], recommend_agents: false };
		return true;
	}

	/** Responsibilities: _review agent option application_. **/
	private apply_review_agent(): boolean {
		if (this._option !== `${this.option_prefix}review-agent`) {
			return false;
		}
		switch (this._next_value) {
			case "codex":
			case "cx":
			case "cxa":
			case "claude":
				break;
			default:
				throw new Error(`Invalid --review-agent value: ${this._next_value}`);
		}
		this._review_options.review_agent = this._next_value;
		this._review_options.skip_review = false;
		return true;
	}

	/** Responsibilities: _review stage option application_. **/
	private apply_review_stage(): boolean {
		if (this._option !== `${this.option_prefix}review-stage`) {
			return false;
		}
		if (!REVIEW_STAGES.some((stage) => stage.id === this._next_value)) {
			throw new Error(`Invalid --review-stage value: ${this._next_value}`);
		}
		if (!this._review_options.review_stages.includes(this._next_value)) {
			this._review_options.review_stages.push(this._next_value);
		}
		return true;
	}

	/** Responsibilities: _task CLI option application_. **/
	private apply_task_option(): boolean {
		if (this.apply_miss_limit()) {
			return true;
		}
		if (this.apply_batch_size()) {
			return true;
		}
		if (this.apply_review_agent()) {
			return true;
		}
		if (this.apply_review_stage()) {
			return true;
		}
		return false;
	}

	/** Responsibilities: _boolean CLI option application_. **/
	private apply_boolean_option(): boolean {
		if (this._option === `${this.option_prefix}force-review`) {
			this._review_options.force_review = true;
			return true;
		}
		if (this._option === `${this.option_prefix}check-source-filters`) {
			this._source_filter_options.check_source_filters = true;
			return true;
		}
		return false;
	}

	/** Responsibilities: _value CLI option application_. **/
	private apply_value_option(): boolean {
		if (this.apply_directory_option()) {
			return true;
		}
		return this.apply_task_option();
	}

	/** Responsibilities: _CLI option application initialization_. **/
	public constructor(input: CliOptionApplicationInput) {
		this._project_options = input.options.project;
		this._review_options = input.options.review;
		this._task_options = input.options.task;
		this._source_filter_options = input.options.source_filter;
		this._option = input.option;
		this._next_value = input.next_value;
		this._has_next_value = input.has_next_value;
		this._path_adapter = input.path_adapter;
	}

	/** Responsibilities: _CLI option application_. **/
	public apply(): boolean {
		if (this._option === SKIP_REVIEW_OPTION) {
			throw new Error(REMOVED_SKIP_REVIEW_MESSAGE);
		}
		if (this._option === `${this.option_prefix}agents`) {
			this.apply_agents();
			return true;
		}
		if (this.apply_boolean_option()) {
			return false;
		}
		if (!this._has_next_value) {
			return false;
		}
		return this.apply_value_option();
	}
}
