import "src/core/project-context/lint_project_context_creator";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import "src/lint_stage_timer";
import { describe, expect, test } from "@jest/globals";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { CliArchitectureReview } from "src/core/support/cli/cli_architecture_review";
import { CommandLineOptions } from "src/core/support/cli/command_line_options";
import { TaskReportingReviewState } from "src/core/support/task/reporting/workspace/reports/documents/task_reporting_review_state";
import { LintStageTimer } from "src/lint_stage_timer";
import { ViolationValue } from "src/model/violation_value";
import { NodePathAdapter } from "src/node_path_adapter";
import type { TaskReviewOperationsContract } from "src/task_protocols";
import { TaskReportingMemoryFixture } from "tests/bridge/ts/core/support/task-reporting-memory-fixture";
import { PROJECT_ROOT } from "tests/core/constants";

describe("CLI task and review process status", () => {
	test("does not start a forced review without a selected agent", async () => {
		const fixture_factory = new TaskReportingMemoryFixture();
		const fixture = fixture_factory.create();
		const crypto_adapter = new NodeCryptoAdapter();
		const review_state = new TaskReportingReviewState({
			root: fixture._root,
			reporting_root: PROJECT_ROOT,
			runtime_adapter: new NodeRuntimeAdapter(),
			file_io: fixture._file_io,
			path_adapter: new NodePathAdapter(),
			crypto_adapter,
			unique_token_adapter: crypto_adapter,
		});
		const review = new CliArchitectureReview(review_state, new LintStageTimer());
		const command_line_options = new CommandLineOptions(["node", "cli.ts", "--force-review"], new NodePathAdapter());
		const options = command_line_options.value();
		const status = await review.status(options, []);

		expect(status).toEqual({ required: false, active: false, completed: false, failed: false });
	});

	test("requests review for clean code when architecture findings remain", async () => {
		const fixture_factory = new TaskReportingMemoryFixture();
		const fixture = fixture_factory.create();
		const crypto_adapter = new NodeCryptoAdapter();
		const review_state = new TaskReportingReviewState({
			root: fixture._root,
			reporting_root: PROJECT_ROOT,
			runtime_adapter: new NodeRuntimeAdapter(),
			file_io: fixture._file_io,
			path_adapter: new NodePathAdapter(),
			crypto_adapter,
			unique_token_adapter: crypto_adapter,
		});
		const review_root = fixture.task_path("review");
		fixture._file_io.create_directory(review_root);
		fixture._file_io.file(fixture.task_path("review/open.md")).write_text("confirmed finding\n");
		const command_line_options = new CommandLineOptions(
			["node", "cli.ts", "--review-agent", "codex"],
			new NodePathAdapter(),
		);
		const options = command_line_options.value();
		const review = new CliArchitectureReview(review_state, new LintStageTimer());
		const status = await review.status(options, []);

		expect(status).toEqual({ required: true, active: true, completed: false, failed: true });
	});

	test("does not request review while code diagnostics remain", async () => {
		const fixture_factory = new TaskReportingMemoryFixture();
		const fixture = fixture_factory.create(new Map([["source.ts", "const value = 1;\n"]]));
		const crypto_adapter = new NodeCryptoAdapter();
		const review_state = new TaskReportingReviewState({
			root: fixture._root,
			reporting_root: PROJECT_ROOT,
			runtime_adapter: new NodeRuntimeAdapter(),
			file_io: fixture._file_io,
			path_adapter: new NodePathAdapter(),
			crypto_adapter,
			unique_token_adapter: crypto_adapter,
		});
		const command_line_options = new CommandLineOptions(
			["node", "cli.ts", "--review-agent", "codex"],
			new NodePathAdapter(),
		);
		const options = command_line_options.value();
		const review = new CliArchitectureReview(review_state, new LintStageTimer());
		const status = await review.status(options, [
			new ViolationValue({
				file: "source.ts",
				line: 1,
				message: "problem",
				hint: "fix",
				rule_id: "example",
				scope_category: "file",
			}),
		]);

		expect(status).toEqual({ required: false, active: false, completed: false, failed: false });
	});

	test("uses review state after the injected agent run", async () => {
		let completed = false;
		const requests: { provider: string; forced: boolean }[] = [];
		const reporting: TaskReviewOperationsContract = {
			review_status: () => ({ required: false, active: false, completed, failed: false }),
			run_review_agent: (provider, options) => {
				requests.push({ provider, forced: options.force_review });
				completed = true;
				return Promise.resolve({ provider, message: "review completed" });
			},
		};
		const review = new CliArchitectureReview(reporting, new LintStageTimer());
		const command_line = new CommandLineOptions(
			["node", "cli.ts", "--force-review", "--review-agent", "codex"],
			new NodePathAdapter(),
		);
		const options = command_line.value();
		const status = await review.status(options, []);

		expect({ status, must_fail: review.must_fail(status), requests }).toEqual({
			status: { required: true, active: false, completed: true, failed: false },
			must_fail: false,
			requests: [{ provider: "codex", forced: true }],
		});
	});
});
