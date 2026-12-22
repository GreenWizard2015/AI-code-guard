import "src/core/project-context/lint_project_context_creator";
import "src/lint_stage_timer";
import { PassThrough } from "node:stream";
import { describe, expect, test } from "@jest/globals";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodePlatformAdapter } from "src/node_platform_adapter";
import { TestExecution } from "test-runner/test_execution";
import { CommandExecutionTestDouble } from "tests/core/command_execution_test_double";
import { PROJECT_ROOT } from "tests/core/constants";

describe("test runner quality checks", () => {
	test("uses the repository root when the test runner has no explicit root", () => {
		const output = { stdout: new PassThrough(), stderr: new PassThrough() };
		const execution = new TestExecution({
			project_root: PROJECT_ROOT,
			command_runner: new CommandExecutionTestDouble([]),
			output: output,
			source_text: new SourceText(),
			path_adapter: new NodePathAdapter(),
			operating_system: new NodePlatformAdapter(),
		});
		execution.run_args(["--help"]);

		const help_output = output.stdout.read();
		const help_text = String(help_output);
		expect({
			usage: help_text.includes(`Usage: pnpm exec tsx ${PROJECT_ROOT}/test-runner/cli.ts`),
			build_first: help_text.includes("Builds the CLI"),
			skip_tests_option: help_text.includes("--skip-tests"),
		}).toEqual({ usage: true, build_first: true, skip_tests_option: true });
	});

	test("runs quality checks before stopping at a failed TypeScript test command", () => {
		const runner = new CommandExecutionTestDouble([...Array.from({ length: 12 }, () => 0), 0, 3]);
		const output = { stdout: new PassThrough(), stderr: new PassThrough() };
		const execution = new TestExecution({
			project_root: PROJECT_ROOT,
			command_runner: runner,
			output: output,
			source_text: new SourceText(),
			path_adapter: new NodePathAdapter(),
			operating_system: new NodePlatformAdapter(),
		});
		const exit_code = execution.run_args(["--headless"]);
		const output_text = output.stdout.read();
		const snapshot = runner.snapshot();
		const calls = [...snapshot.calls];
		const expected_test_commands = [
			["python3", "-m", "pytest", `${PROJECT_ROOT}/tests/python-bridge`, `${PROJECT_ROOT}/tests/e2e`],
			["pnpm", "--dir", PROJECT_ROOT, "exec", "jest"],
		];

		expect({
			calls,
			exit_code,
			success_message: String(output_text).includes("All tests passed!"),
		}).toEqual({
			calls: expect.arrayContaining(expected_test_commands),
			exit_code: 3,
			success_message: false,
		});
	});

	test("runs all quality checks and skips both test suites when requested", () => {
		const runner = new CommandExecutionTestDouble(Array.from({ length: 12 }, () => 0));
		const output = { stdout: new PassThrough(), stderr: new PassThrough() };
		const execution = new TestExecution({
			project_root: PROJECT_ROOT,
			command_runner: runner,
			output: output,
			source_text: new SourceText(),
			path_adapter: new NodePathAdapter(),
			operating_system: new NodePlatformAdapter(),
		});
		const exit_code = execution.run_args(["--headless", "--skip-tests"]);
		const calls = runner.snapshot().calls;
		const output_text = String(output.stdout.read());
		const biome_lint_call = calls.find((call) => call.includes("biome") && call.includes("lint"));
		let biome_lints_test_sources = false;
		if (biome_lint_call !== undefined) {
			biome_lints_test_sources = biome_lint_call.includes(`${PROJECT_ROOT}/tests`);
		}

		expect({
			exit_code,
			call_count: calls.length,
			test_commands: calls.filter((call) => call.includes("pytest") || call.includes("jest")),
			biome_lints_test_sources,
			skip_message: output_text.includes("Tests skipped by request."),
		}).toEqual({
			exit_code: 0,
			call_count: 12,
			test_commands: [],
			biome_lints_test_sources: true,
			skip_message: true,
		});
	});

	test("stops immediately when the CLI build fails", () => {
		const runner = new CommandExecutionTestDouble([7]);
		const output = { stdout: new PassThrough(), stderr: new PassThrough() };
		const execution = new TestExecution({
			project_root: PROJECT_ROOT,
			command_runner: runner,
			output: output,
			source_text: new SourceText(),
			path_adapter: new NodePathAdapter(),
			operating_system: new NodePlatformAdapter(),
		});
		const exit_code = execution.run_args(["--headless"]);
		const expected_build_calls = [["pnpm", "--dir", PROJECT_ROOT, "build:cli"]];

		expect({ exit_code, calls: runner.snapshot().calls }).toEqual({
			exit_code: 7,
			calls: expected_build_calls,
		});
	});

	test("stops before tests when a quality check fails", () => {
		const runner = new CommandExecutionTestDouble([0, 0, 0, 0, 3]);
		const output = { stdout: new PassThrough(), stderr: new PassThrough() };
		const execution = new TestExecution({
			project_root: PROJECT_ROOT,
			command_runner: runner,
			output: output,
			source_text: new SourceText(),
			path_adapter: new NodePathAdapter(),
			operating_system: new NodePlatformAdapter(),
		});
		const exit_code = execution.run_args(["--headless"]);
		const output_text = output.stdout.read();
		const snapshot = runner.snapshot();
		const calls = [...snapshot.calls];
		const last_call = calls.at(-1);
		let failed_command: string[] = [];
		if (last_call !== undefined) {
			failed_command = last_call.slice(0, 7);
		}
		const expected_failed_command = ["pnpm", "--dir", PROJECT_ROOT, "exec", "biome", "lint", "--reporter=summary"];

		expect({
			call_count: calls.length,
			exit_code,
			failed_command,
			success_message: String(output_text).includes("All tests passed!"),
		}).toEqual({
			call_count: 5,
			exit_code: 3,
			failed_command: expected_failed_command,
			success_message: false,
		});
	});

	test("returns a quality command failure without printing success", () => {
		const runner = new CommandExecutionTestDouble([0, 0, 0, 0, 3]);
		const output = { stdout: new PassThrough(), stderr: new PassThrough() };
		const execution = new TestExecution({
			project_root: PROJECT_ROOT,
			command_runner: runner,
			output: output,
			source_text: new SourceText(),
			path_adapter: new NodePathAdapter(),
			operating_system: new NodePlatformAdapter(),
		});
		const exit_code = execution.run_args(["--headless"]);
		const output_text = output.stdout.read();
		const snapshot = runner.snapshot();

		expect({
			exit_code,
			command_count: snapshot.calls.length,
			success_message: String(output_text).includes("All tests passed!"),
		}).toEqual({
			exit_code: 3,
			command_count: 5,
			success_message: false,
		});
	});

	test("runs all quality checks before tests and reports successful completion", () => {
		const runner = new CommandExecutionTestDouble(Array.from({ length: 14 }, () => 0));
		const output = { stdout: new PassThrough(), stderr: new PassThrough() };
		const execution = new TestExecution({
			project_root: PROJECT_ROOT,
			command_runner: runner,
			output: output,
			source_text: new SourceText(),
			path_adapter: new NodePathAdapter(),
			operating_system: new NodePlatformAdapter(),
		});
		const exit_code = execution.run_args(["--headless", "--force-review", "--review-agent", "codex"]);
		const snapshot = runner.snapshot();
		const calls = [...snapshot.calls];
		const all_arguments = calls.flat();
		const quality_commands = calls.slice(1, 12).map((call) => {
			if (call[0] === "python3") {
				return call[2];
			}
			if (call[0] === "vulture") {
				return call[0];
			}
			return call.slice(3, 5).join(" ");
		});
		const review_arguments = new Set(["--force-review", "--review-agent", "codex"]);
		const expected_build_command = ["pnpm", "--dir", PROJECT_ROOT, "build:cli"];
		const expected_test_commands = [
			["python3", "-m", "pytest", `${PROJECT_ROOT}/tests/python-bridge`, `${PROJECT_ROOT}/tests/e2e`],
			["pnpm", "--dir", PROJECT_ROOT, "exec", "jest"],
		];
		const expected_quality_commands = [
			"exec biome",
			"exec biome",
			"exec tsc",
			"exec biome",
			"black",
			"ruff",
			"pyflakes",
			"mypy",
			"vulture",
			"lint --",
			"validate:rule-docs",
		];
		const expected_review_options = ["--force-review", "--review-agent", "codex"];

		expect({
			exit_code,
			build_command: calls[0],
			success_message: String(output.stdout.read()).includes("All tests passed!"),
			test_commands: calls.slice(-2),
			quality_commands,
			review_options: all_arguments.filter((argument) =>
				review_arguments.has(argument),
			),
		}).toEqual({
			exit_code: 0,
			build_command: expected_build_command,
			success_message: true,
			test_commands: expected_test_commands,
			quality_commands: expected_quality_commands,
			review_options: expected_review_options,
		});
	});
});
