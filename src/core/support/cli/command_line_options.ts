import { INVALID_AGENT_BATCH_SIZE_MESSAGE, MINIMUM_AGENT_BATCH_SIZE } from "src/core/constants";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { CliOptionsParseResult } from "src/core/support/cli/cli_options_parse_result";
import { CliScopeOptionValidation } from "src/core/support/cli/cli_scope_option_validation";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { CommandLineOptionsContract } from "src/task_protocols";
import type { CliOptions, CliOptionsParseResultContract } from "src/task_types";

/** Responsibilities: _CLI argument parsing_, _task option application_. **/
export class CommandLineOptions implements CommandLineOptionsContract {
	private readonly _scope_validation: CliScopeOptionValidation;

	/** Responsibilities: _default CLI option values_. **/
	private default_options(): CliOptions {
		const node_process_adapter = new NodeRuntimeAdapter();
		return {
			project: { ignored_directories: [], entry_files: [], root: node_process_adapter.working_directory() },
			review: { skip_review: true, force_review: false, review_agent: "none", review_stages: [] },
			task: {
				batch_size: 10,
				agent_mode: { package_count: 1, test_target_links: [], recommend_agents: true },
				cache_miss_usage: 101,
			},
			source_filter: { check_source_filters: false },
		};
	}

	/** Responsibilities: _task option normalization_. **/

	/** Responsibilities: _CLI argument ownership_. **/
	public constructor(arguments_list: readonly string[], path_adapter: NodePathAdapterProtocol) {
		this._scope_validation = new CliScopeOptionValidation(arguments_list, path_adapter);
	}

	/** Responsibilities: _CLI option validation_. **/
	public validated_options(): CliOptionsParseResultContract {
		const options = this.default_options();
		const validation_error = this._scope_validation.initial_validation_error();
		if (validation_error.length > 0) {
			return new CliOptionsParseResult(false, validation_error, options);
		}
		this._scope_validation.apply_arguments(options);
		const invalid_batch_size = options.task.batch_size < MINIMUM_AGENT_BATCH_SIZE;
		if (invalid_batch_size) {
			return new CliOptionsParseResult(false, INVALID_AGENT_BATCH_SIZE_MESSAGE, options);
		}
		return new CliOptionsParseResult(true, "", options);
	}

	/** Responsibilities: _CLI option value access_. **/
	public value(): CliOptions {
		const result = this.validated_options();
		if (!result.valid()) {
			throw new Error(result.error_message());
		}
		return result.options();
	}
}
