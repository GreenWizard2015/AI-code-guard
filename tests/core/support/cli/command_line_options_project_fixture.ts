import type { CliOptions } from "src/task_types";
import type { CommandLineOptionsProjectCliRunner } from "tests/core/support/cli/command_line_options_project_cli_runner";
import type { CommandLineOptionsProjectStateFactory } from "tests/core/support/cli/command_line_options_project_state_factory";
import type { CommandLineOptionsProjectState, IgnoredSourceCliOutcome } from "tests/core/support/cli/types";

/** Responsibilities: _project fixture creation_, _CLI execution_, _state coordination_. **/
export class CommandLineOptionsProjectFixture {
	private readonly _state_factory: CommandLineOptionsProjectStateFactory;
	private readonly _cli_runner: CommandLineOptionsProjectCliRunner;

	/** Responsibilities: _project fixture initialization_. **/
	public constructor(
		state_factory: CommandLineOptionsProjectStateFactory,
		cli_runner: CommandLineOptionsProjectCliRunner,
	) {
		this._state_factory = state_factory;
		this._cli_runner = cli_runner;
	}

	/** Responsibilities: _test project state creation_. **/
	public create(source: string): CommandLineOptionsProjectState {
		return this._state_factory.create(source);
	}

	/** Responsibilities: _ignored source CLI execution_. **/
	public run_cli_ignoring_source(
		project: CommandLineOptionsProjectState,
		options: CliOptions,
		ignored_source: string,
		source_text: string,
	): Promise<IgnoredSourceCliOutcome> {
		return this._cli_runner.run_cli_ignoring_source(project, options, ignored_source, source_text);
	}
}
