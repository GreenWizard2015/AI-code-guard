import "src/core/project-context/lint_project_context_creator";
import { PassThrough } from "node:stream";
import { describe, expect, test } from "@jest/globals";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodePlatformAdapter } from "src/node_platform_adapter";
import { QualityCheckProcess } from "test-runner/quality_check_process";
import { TestExecution } from "test-runner/test_execution";
import { CommandExecutionTestDouble } from "tests/core/command_execution_test_double";
import { PROJECT_ROOT } from "tests/core/constants";

describe("quality check review options", () => {
	test("passes force-review only when a review agent is selected", () => {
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
		const status = quality_checks.run({ force_review: true, review_agent: "codex" });
		const lint_call = runner
			.snapshot()
			.calls.find((call) => call.slice(0, project_lint_command.length).join(" ") === project_lint_command.join(" "));

		let force_requested = false;
		if (lint_call !== undefined) {
			force_requested = lint_call.includes("--force-review");
		}

		expect({ status, force_requested }).toEqual({
			status: 0,
			force_requested: true,
		});
	});

	test("passes the selected review agent to coding lint", () => {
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
		quality_checks.run({ force_review: false, review_agent: "codex" });
		const lint_call = runner
			.snapshot()
			.calls.find((call) => call.slice(0, project_lint_command.length).join(" ") === project_lint_command.join(" "));
		let selected_agent: string | undefined;
		if (lint_call !== undefined) {
			const agent_option_index = lint_call.indexOf("--review-agent");
			if (agent_option_index >= 0) {
				selected_agent = lint_call[agent_option_index + 1];
			}
		}

		expect(selected_agent).toBe("codex");
	});

	test("does not add review flags when no review agent is selected", () => {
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
		const lint_call = runner
			.snapshot()
			.calls.find((call) => call.slice(0, project_lint_command.length).join(" ") === project_lint_command.join(" "));
		const expected_lint_call = ["pnpm", "--dir", PROJECT_ROOT, "lint", "--", "--ignore-dir", ".codex"];
		expect(status).toBe(0);
		expect(lint_call).toEqual(expected_lint_call);
	});

	test("skips review in headless mode unless a review agent is selected", () => {
		const project_lint_command = ["pnpm", "--dir", PROJECT_ROOT, "lint"];
		const runner = new CommandExecutionTestDouble(Array.from({ length: 20 }, () => 0));
		const execution = new TestExecution({
			project_root: PROJECT_ROOT,
			command_runner: runner,
			output: { stdout: new PassThrough(), stderr: new PassThrough() },
			source_text: new SourceText(),
			path_adapter: new NodePathAdapter(),
			operating_system: new NodePlatformAdapter(),
		});
		execution.run_args(["--headless", "--force-review"]);
		const lint_call = runner
			.snapshot()
			.calls.find((call) => call.slice(0, project_lint_command.length).join(" ") === project_lint_command.join(" "));
		let has_agent = false;
		let has_force = false;
		let has_skip = false;
		if (lint_call !== undefined) {
			has_agent = lint_call.includes("--review-agent");
			has_force = lint_call.includes("--force-review");
			has_skip = lint_call.includes("--skip-review");
		}

		expect({
			has_agent,
			has_force,
			has_skip,
		}).toEqual({ has_agent: false, has_force: false, has_skip: false });
	});

	test("preserves an explicitly selected review provider", () => {
		const project_lint_command = ["pnpm", "--dir", PROJECT_ROOT, "lint"];
		const runner = new CommandExecutionTestDouble(Array.from({ length: 20 }, () => 0));
		const execution = new TestExecution({
			project_root: PROJECT_ROOT,
			command_runner: runner,
			output: { stdout: new PassThrough(), stderr: new PassThrough() },
			source_text: new SourceText(),
			path_adapter: new NodePathAdapter(),
			operating_system: new NodePlatformAdapter(),
		});
		execution.run_args(["--headless", "--force-review", "--review-agent", "claude"]);
		const lint_call = runner
			.snapshot()
			.calls.find((call) => call.slice(0, project_lint_command.length).join(" ") === project_lint_command.join(" "));
		let selected_agent: string | undefined;
		if (lint_call !== undefined) {
			const agent_index = lint_call.indexOf("--review-agent");
			if (agent_index >= 0) {
				selected_agent = lint_call[agent_index + 1];
			}
		}

		expect({
			has_claude: selected_agent === "claude",
			has_codex: selected_agent === "codex",
		}).toEqual({ has_claude: true, has_codex: false });
	});
});
