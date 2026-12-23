import "src/core/project-context/lint_project_context_creator";
import "src/lint_stage_timer";
import { describe, expect, test } from "@jest/globals";
import { CommandLineOptions } from "src/core/support/cli/command_line_options";
import { LintStageTimer } from "src/lint_stage_timer";
import { NodePathAdapter } from "src/node_path_adapter";
import { TaskReviewFailingSourceIO } from "tests/bridge/ts/core/task-review-failing-source-io";
import { TaskReviewMemoryFixture } from "tests/core/support/cli/task_review_memory_fixture";

describe("CLI task and review process status", () => {
	test("returns a failing status for a blocking lint report", async () => {
		const fixture_factory = new TaskReviewMemoryFixture();
		const fixture = fixture_factory.create("type Value = string;\n", "functions.ts");
		const cli = fixture.cli();
		const command_line_options = new CommandLineOptions(
			["node", "cli.ts", "--root", fixture._root],
			new NodePathAdapter(),
		);
		const status = await cli.run_project(command_line_options.value(), new LintStageTimer());

		expect(status).toEqual({ lint_failed: true, review_failed: false, termination: { kind: "normal", code: 0 } });
	});

	test("preserves the project error from in-memory source discovery", async () => {
		const fixture_factory = new TaskReviewMemoryFixture();
		const fixture = fixture_factory.create("const value = 1;\n");
		const project_error = new Error("project source failure");
		const command_line_options = new CommandLineOptions(
			["node", "cli.ts", "--root", fixture._root],
			new NodePathAdapter(),
		);
		const cli = fixture.cli_with_source_io(new TaskReviewFailingSourceIO(project_error));
		const result = await cli.run_project(command_line_options.value(), fixture.stage_timer()).then(
			() => undefined,
			(error) => error,
		);

		expect(result).toBe(project_error);
	});
});
