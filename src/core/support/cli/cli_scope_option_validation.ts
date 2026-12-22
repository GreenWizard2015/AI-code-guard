import { IGNORE_DIRECTORY_OPTION, REVIEW_AGENT_OPTION, SKIP_REVIEW_OPTION } from "src/constants";
import { CliOptionApplication } from "src/core/support/cli/cli_option_application";
import type { CliArgumentValue } from "src/core/support/cli/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { CliOptionApplicationInput } from "src/task_protocols";
import type { CliOptions } from "src/task_types";

/** Responsibilities: _CLI option validation_, _option application_. **/
export class CliScopeOptionValidation {
	private readonly _arguments_list: readonly string[];
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _option_prefix = "--";
	private readonly _agent_option = "--agents";
	private readonly _batch_size_option = "--batch-size";
	private readonly _miss_limit_option = "--cache-miss-usage";
	private readonly _policy_option = "--policy";
	private readonly _review_stage_option = "--review-stage";
	private readonly _value_options: ReadonlySet<string>;

	/** Responsibilities: _agent argument validation_. **/
	private validate_agent_argument(value: string): string {
		const agents = Number(value);
		if (!Number.isInteger(agents) || agents < 1) {
			return `Invalid ${this._agent_option} value: ${value}`;
		}
		return "";
	}

	/** Responsibilities: _cache miss argument validation_. **/
	private miss_limit_error(argument: CliArgumentValue): string {
		const value = argument.next_value;
		const percentage = Number(value);
		if (!argument.has_next_value || value.startsWith(this._option_prefix)) {
			return `Invalid --cache-miss-usage value: ${value}`;
		}
		if (!Number.isInteger(percentage)) {
			return `Invalid --cache-miss-usage value: ${value}`;
		}
		if (percentage < 0 || percentage > 101) {
			return `Invalid --cache-miss-usage value: ${value}`;
		}
		return "";
	}

	/** Responsibilities: _cache miss value selection_. **/
	private miss_limit_values(): CliArgumentValue[] {
		const values: CliArgumentValue[] = [];
		for (let index = 0; index < this._arguments_list.length; index += 1) {
			if (this._arguments_list[index] !== this._miss_limit_option) {
				continue;
			}
			const next_value = this._arguments_list[index + 1];
			values.push({ next_value: next_value ?? "", has_next_value: next_value !== undefined });
			index += 1;
		}
		return values;
	}

	/** Responsibilities: _cache miss option validation_. **/
	private validate_miss_limit(): string {
		const values = this.miss_limit_values();
		for (const value of values) {
			const error = this.miss_limit_error(value);
			if (error.length > 0) {
				return error;
			}
		}
		if (values.length > 1) {
			return "--cache-miss-usage may be specified only once.";
		}
		return "";
	}

	/** Responsibilities: _agent option validation_. **/
	private validate_agents(): string {
		for (let index = 0; index < this._arguments_list.length; index += 1) {
			const option = this._arguments_list[index] ?? "";
			if (option === this._agent_option) {
				const error_message = this.validate_agent_argument(this._arguments_list[index + 1] ?? "");
				if (error_message.length > 0) {
					return error_message;
				}
			}
			if (this._value_options.has(option) && this._arguments_list[index + 1] !== undefined) {
				index += 1;
			}
		}
		return "";
	}

	/** Responsibilities: _policy argument validation_. **/
	private validate_removed_option(): string {
		if (this._arguments_list.includes(this._policy_option)) {
			return `${this._policy_option} has been removed; all findings are always included.`;
		}
		return "";
	}

	/** Responsibilities: _unknown CLI option rejection_. **/
	private validate_unknown_options(): string {
		const boolean_options = new Set([
			`${this._option_prefix}force-review`,
			`${this._option_prefix}check-source-filters`,
			SKIP_REVIEW_OPTION,
			this._policy_option,
		]);
		for (const option of this._arguments_list) {
			if (!option.startsWith(this._option_prefix) || option === this._option_prefix) {
				continue;
			}
			if (this._value_options.has(option) || boolean_options.has(option)) {
				continue;
			}
			return `Unknown CLI option: ${option}`;
		}
		return "";
	}

	/** Responsibilities: _CLI scope validation state_. **/
	public constructor(arguments_list: readonly string[], path_adapter: NodePathAdapterProtocol) {
		this._arguments_list = arguments_list;
		this._path_adapter = path_adapter;
		this._value_options = new Set([
			this._agent_option,
			this._batch_size_option,
			this._miss_limit_option,
			"--entry-file",
			IGNORE_DIRECTORY_OPTION,
			REVIEW_AGENT_OPTION,
			this._review_stage_option,
			"--root",
		]);
	}

	/** Responsibilities: _CLI option application_. **/
	public apply_arguments(options: CliOptions): void {
		for (let index = 0; index < this._arguments_list.length; index += 1) {
			const option = this._arguments_list[index] ?? "";
			const candidate = this._arguments_list[index + 1];
			const input: CliOptionApplicationInput = {
				options,
				path_adapter: this._path_adapter,
				option,
				next_value: candidate ?? "",
				has_next_value: candidate !== undefined,
			};
			const application = new CliOptionApplication(input);
			if (application.apply()) {
				index += 1;
			}
		}
	}

	/** Responsibilities: _ordered option validation_. **/
	public initial_validation_error(): string {
		const miss_limit_error = this.validate_miss_limit();
		if (miss_limit_error.length > 0) {
			return miss_limit_error;
		}
		const agent_error = this.validate_agents();
		if (agent_error.length > 0) {
			return agent_error;
		}
		const removed_option_error = this.validate_removed_option();
		if (removed_option_error.length > 0) {
			return removed_option_error;
		}
		return this.validate_unknown_options();
	}
}
