import "src/core/project-context/lint_project_context_creator";
import { PassThrough } from "node:stream";
import { describe, expect, test } from "@jest/globals";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodePlatformAdapter } from "src/node_platform_adapter";
import { QualityCheckDefinitions } from "test-runner/quality_check_definitions";
import { QualityCheckProcess } from "test-runner/quality_check_process";
import { CommandExecutionTestDouble } from "tests/core/command_execution_test_double";
import { PROJECT_ROOT } from "tests/core/constants";

describe("quality check execution", () => {
	test("skips quality commands for a skipped test-runner request", () => {
		const runner = new CommandExecutionTestDouble([]);
		const quality_checks = new QualityCheckProcess({
			project_root: PROJECT_ROOT,
			command_runner: runner,
			output: {
				stdout: new PassThrough(),
				stderr: new PassThrough(),
			},
			source_text: new SourceText(),
			path_adapter: new NodePathAdapter(),
			operating_system: new NodePlatformAdapter(),
		});
		const status = quality_checks.run_test_request({
			args: [],
			help_requested: false,
			headless: true,
			skip_quality: true,
			skip_tests: false,
			force_review: false,
			review_agent: "none",
		});

		expect({ status, calls: runner.snapshot().calls }).toEqual({ status: 0, calls: [] });
	});

	test("returns the failed quality command status", () => {
		const runner = new CommandExecutionTestDouble([3, 0]);
		const quality_checks = new QualityCheckProcess({
			project_root: PROJECT_ROOT,
			command_runner: runner,
			output: {
				stdout: new PassThrough(),
				stderr: new PassThrough(),
			},
			source_text: new SourceText(),
			path_adapter: new NodePathAdapter(),
			operating_system: new NodePlatformAdapter(),
		});
		const status = quality_checks.run({ force_review: false, review_agent: "none" });
		const snapshot = runner.snapshot();

		expect({ status, call_count: snapshot.calls.length }).toEqual({
			status: 3,
			call_count: 1,
		});
	});

	test.each([
		"TypeScript import sorting",
		"TypeScript formatting",
		"TypeScript types and unused declarations",
		"TypeScript linting",
		"Python formatting",
		"Ruff Python linting",
		"Python unused imports and names",
		"Python type checking",
		"Python unused functions and classes",
		"Coding lint",
		"Rule documentation validation",
	])("stops at quality stage %s", (label) => {
		const definitions = new QualityCheckDefinitions(
			PROJECT_ROOT,
			new SourceText(),
			new NodePathAdapter(),
			new NodePlatformAdapter(),
		);
		const quality_checks_list = definitions.all_checks();
		const failed_index = quality_checks_list.findIndex((check) => check.label === label);
		const statuses = Array.from({ length: quality_checks_list.length }, () => 0);
		if (failed_index >= 0) {
			statuses[failed_index] = 3;
		}
		const runner = new CommandExecutionTestDouble(statuses);
		const quality_checks = new QualityCheckProcess({
			project_root: PROJECT_ROOT,
			command_runner: runner,
			output: {
				stdout: new PassThrough(),
				stderr: new PassThrough(),
			},
			source_text: new SourceText(),
			path_adapter: new NodePathAdapter(),
			operating_system: new NodePlatformAdapter(),
		});
		const status = quality_checks.run({ force_review: false, review_agent: "none" });

		const expected_checks = quality_checks_list.slice(0, failed_index + 1);
		const expected_calls = expected_checks.map((check) => [check.command, ...check.args]);
		expect({ status, calls: runner.snapshot().calls }).toEqual({
			status: 3,
			calls: expected_calls,
		});
	});

	test("runs rule documentation validation immediately after coding lint", () => {
		const project_lint_command = ["pnpm", "--dir", PROJECT_ROOT, "lint"];
		const runner = new CommandExecutionTestDouble(Array.from({ length: 20 }, () => 0));
		const quality_checks = new QualityCheckProcess({
			project_root: PROJECT_ROOT,
			command_runner: runner,
			output: {
				stdout: new PassThrough(),
				stderr: new PassThrough(),
			},
			source_text: new SourceText(),
			path_adapter: new NodePathAdapter(),
			operating_system: new NodePlatformAdapter(),
		});
		const status = quality_checks.run({ force_review: false, review_agent: "none" });
		const snapshot = runner.snapshot();
		const lint_index = snapshot.calls.findIndex(
			(call) => call.slice(0, project_lint_command.length).join(" ") === project_lint_command.join(" "),
		);
		const documentation_index = snapshot.calls.findIndex((call) => call.includes("validate:rule-docs"));
		expect({
			status,
			documentation_follows_lint: documentation_index === lint_index + 1,
		}).toEqual({
			status: 0,
			documentation_follows_lint: true,
		});
	});

	test("uses the rule documentation validation command", () => {
		const runner = new CommandExecutionTestDouble(Array.from({ length: 20 }, () => 0));
		const quality_checks = new QualityCheckProcess({
			project_root: PROJECT_ROOT,
			command_runner: runner,
			output: {
				stdout: new PassThrough(),
				stderr: new PassThrough(),
			},
			source_text: new SourceText(),
			path_adapter: new NodePathAdapter(),
			operating_system: new NodePlatformAdapter(),
		});
		quality_checks.run({ force_review: false, review_agent: "none" });
		const documentation_call = runner.snapshot().calls.find((call) => call.includes("validate:rule-docs"));
		let documentation_command = "";
		if (documentation_call !== undefined) {
			documentation_command = documentation_call.join(" ");
		}

		expect(documentation_command).toBe(`pnpm --dir ${PROJECT_ROOT} validate:rule-docs`);
	});
});
