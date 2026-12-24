import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { REVIEW_STAGES } from "src/constants";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodePathAdapter } from "src/node_path_adapter";
import { ReviewAgentProcessLifecycleFixture } from "tests/bridge/ts/core/review-agent/review-agent-process-lifecycle-fixture";
import "src/core/project-context/lint_project_context_creator";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { TaskReview } from "src/core/support/task/reporting/workspace/review/task_review";
import { TaskReviewAgent } from "src/core/support/task/reporting/workspace/review/task_review_agent";
import { REVIEW_FAILURE_FILE } from "src/core/support/task/review-agent/constants";
import { ReviewAgentHooks } from "src/core/support/task/review-agent/hooks/review_agent_hooks";
import { ReviewAgentFiles } from "src/core/support/task/review-agent/review_agent_files";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { RecordingProcess } from "tests/bridge/ts/core/recording-review-process";
import { StubReviewHooks } from "tests/bridge/ts/core/review-agent/stub-review-hooks";
import { StubTaskReviewRunner } from "tests/bridge/ts/core/stub_task_review_runner";
import { COMPLETED_REVIEW_RESULT, PROJECT_ROOT } from "tests/core/constants";
import { TaskReviewAgentFixture } from "tests/core/support/task/reporting/workspace/review/task-review-agent-fixture";

describe("task review agent", () => {
	test("keeps confirmed findings open", async () => {
		const fixture = new TaskReviewAgentFixture(new InMemoryFileIO(), new NodePathAdapter());
		fixture.initialize();
		const { root, _io } = fixture;
		const runner = new StubTaskReviewRunner(
			{ ...COMPLETED_REVIEW_RESULT, no_issues: false },
			"# Finding\n\nConfirmed.\n",
			false,
			_io,
		);
		const crypto_adapter = new NodeCryptoAdapter();
		const review = new TaskReviewAgent({
			root,
			reporting_root: PROJECT_ROOT,
			node_runtime_adapter: new NodeRuntimeAdapter(),
			path_adapter: fixture.path_adapter(),
			agent_catalog: runner,
			hooks: new StubReviewHooks(),
			hook_command: "/tools/tsx",
			hook_file: "/tools/agent-hooks.ts",
			identity: {
				file_io: _io,
				crypto_adapter: crypto_adapter,
				unique_token_adapter: crypto_adapter,
			},
			runtime: { adapter: new ReviewAgentProcessLifecycleFixture() },
		});
		await review.run_parallel("codex", {
			force_review: false,
			review_stages: [],
		});
		const files = new ReviewAgentFiles(
			join(root, ".ai-code-guard", "review"),
			_io,
			"review-boundaries-",
			Number.NEGATIVE_INFINITY,
			fixture.path_adapter(),
		);
		const task_review = new TaskReview({
			root,
			file_io: _io,
			path_adapter: fixture.path_adapter(),
			crypto_adapter: new NodeCryptoAdapter(),
		});
		expect({ completed: task_review.completed(), findings: files.review_notes().length }).toEqual({
			completed: false,
			findings: 1,
		});
	});

	test("does not certify a source changed during review", async () => {
		const fixture = new TaskReviewAgentFixture(new InMemoryFileIO(), new NodePathAdapter());
		fixture.initialize();
		const { root, _io } = fixture;
		const runner = new StubTaskReviewRunner(COMPLETED_REVIEW_RESULT, "", true, _io);
		const crypto_adapter = new NodeCryptoAdapter();
		const review = new TaskReviewAgent({
			root,
			reporting_root: PROJECT_ROOT,
			node_runtime_adapter: new NodeRuntimeAdapter(),
			path_adapter: fixture.path_adapter(),
			agent_catalog: runner,
			hooks: new StubReviewHooks(),
			hook_command: "/tools/tsx",
			hook_file: "/tools/agent-hooks.ts",
			identity: {
				file_io: _io,
				crypto_adapter: crypto_adapter,
				unique_token_adapter: crypto_adapter,
			},
			runtime: { adapter: new ReviewAgentProcessLifecycleFixture() },
		});
		const execution = await review.run_parallel("codex", {
			force_review: false,
			review_stages: [],
		});
		expect({
			provider: execution.provider,
			failure: _io.file(join(root, ".ai-code-guard", "review", REVIEW_FAILURE_FILE)).file_text(),
		}).toEqual({
			provider: "none",
			failure: expect.stringContaining("Project source changed during architecture review"),
		});
	});

	test("does not certify a review rejected by the stop hook", async () => {
		const fixture = new TaskReviewAgentFixture(new InMemoryFileIO(), new NodePathAdapter());
		fixture.initialize();
		const { root, _io } = fixture;
		const runner = new StubTaskReviewRunner(COMPLETED_REVIEW_RESULT, "", false, _io);
		const hooks = new StubReviewHooks();
		hooks.reject_stop_events();
		const crypto_adapter = new NodeCryptoAdapter();
		const review = new TaskReviewAgent({
			root,
			reporting_root: PROJECT_ROOT,
			node_runtime_adapter: new NodeRuntimeAdapter(),
			path_adapter: fixture.path_adapter(),
			agent_catalog: runner,
			hooks,
			hook_command: "/tools/tsx",
			hook_file: "/tools/agent-hooks.ts",
			identity: {
				file_io: _io,
				crypto_adapter: crypto_adapter,
				unique_token_adapter: crypto_adapter,
			},
			runtime: { adapter: new ReviewAgentProcessLifecycleFixture() },
		});
		const execution = await review.run_parallel("codex", {
			force_review: false,
			review_stages: [],
		});
		const task_review = new TaskReview({
			root,
			file_io: _io,
			path_adapter: fixture.path_adapter(),
			crypto_adapter: new NodeCryptoAdapter(),
		});
		expect({ execution, completed: task_review.completed() }).toEqual({
			execution: { provider: "none", message: "stop hook failed" },
			completed: false,
		});
	});

	test("does not certify a review when the production hook returns a denial", async () => {
		const fixture = new TaskReviewAgentFixture(new InMemoryFileIO(), new NodePathAdapter());
		fixture.initialize();
		const { root, _io } = fixture;
		const runner = new StubTaskReviewRunner(COMPLETED_REVIEW_RESULT, "", false, _io);
		const process = new RecordingProcess();
		process.set_hook_result({
			exit_code: 0,
			stdout: JSON.stringify({ allowed: false, reason: "review is incomplete" }),
			stderr: "",
		});
		const hooks = new ReviewAgentHooks(root, "/tools/tsx", "/tools/agent-hooks.ts", process);
		const crypto_adapter = new NodeCryptoAdapter();
		const review = new TaskReviewAgent({
			root,
			reporting_root: PROJECT_ROOT,
			node_runtime_adapter: new NodeRuntimeAdapter(),
			path_adapter: fixture.path_adapter(),
			agent_catalog: runner,
			hooks,
			hook_command: "/tools/tsx",
			hook_file: "/tools/agent-hooks.ts",
			identity: {
				file_io: _io,
				crypto_adapter: crypto_adapter,
				unique_token_adapter: crypto_adapter,
			},
			runtime: { adapter: new ReviewAgentProcessLifecycleFixture() },
		});
		const execution = await review.run_parallel("codex", {
			force_review: false,
			review_stages: [],
		});
		expect({
			provider: execution.provider,
			message: execution.message,
			failure: _io.file(join(root, ".ai-code-guard", "review", REVIEW_FAILURE_FILE)).file_text(),
		}).toEqual({
			provider: "none",
			message: "Error: review is incomplete",
			failure: expect.stringContaining("review is incomplete"),
		});
	});

	test("records hook process failures as an unsuccessful review", async () => {
		const fixture = new TaskReviewAgentFixture(new InMemoryFileIO(), new NodePathAdapter());
		fixture.initialize();
		const { root, _io } = fixture;
		const runner = new StubTaskReviewRunner(COMPLETED_REVIEW_RESULT, "", false, _io);
		const process = new RecordingProcess();
		process.set_hook_result({ exit_code: 2, stdout: "", stderr: "hook sentinel" });
		const hooks = new ReviewAgentHooks(root, "/tools/tsx", "/tools/agent-hooks.ts", process);
		const crypto_adapter = new NodeCryptoAdapter();
		const review = new TaskReviewAgent({
			root,
			reporting_root: PROJECT_ROOT,
			node_runtime_adapter: new NodeRuntimeAdapter(),
			path_adapter: fixture.path_adapter(),
			agent_catalog: runner,
			hooks,
			hook_command: "/tools/tsx",
			hook_file: "/tools/agent-hooks.ts",
			identity: {
				file_io: _io,
				crypto_adapter: crypto_adapter,
				unique_token_adapter: crypto_adapter,
			},
			runtime: { adapter: new ReviewAgentProcessLifecycleFixture() },
		});
		const result = await review.run_parallel("codex", {
			force_review: false,
			review_stages: ["boundaries"],
		});
		const failure_path = join(root, ".ai-code-guard", "review", REVIEW_FAILURE_FILE);
		const failure = _io.file(failure_path).file_text();

		expect({ provider: result.provider, message: result.message, failure }).toEqual({
			provider: "none",
			message: "Error: Review hook failed: hook sentinel",
			failure: expect.stringContaining("hook sentinel"),
		});
	});

	test.each(REVIEW_STAGES.map((stage) => stage.id))(
		"does not certify a review when the %s stage stop hook is rejected",
		async (stage) => {
			const fixture = new TaskReviewAgentFixture(new InMemoryFileIO(), new NodePathAdapter());
			fixture.initialize();
			const { root, _io } = fixture;
			const runner = new StubTaskReviewRunner(COMPLETED_REVIEW_RESULT, "", false, _io);
			const hooks = new StubReviewHooks();
			hooks.reject_stage_stop(stage);
			const crypto_adapter = new NodeCryptoAdapter();
			const review = new TaskReviewAgent({
				root,
				reporting_root: PROJECT_ROOT,
				node_runtime_adapter: new NodeRuntimeAdapter(),
				path_adapter: fixture.path_adapter(),
				agent_catalog: runner,
				hooks,
				hook_command: "/tools/tsx",
				hook_file: "/tools/agent-hooks.ts",
				identity: {
					file_io: _io,
					crypto_adapter: crypto_adapter,
					unique_token_adapter: crypto_adapter,
				},
				runtime: { adapter: new ReviewAgentProcessLifecycleFixture() },
			});
			const execution = await review.run_parallel("codex", {
				force_review: false,
				review_stages: [],
			});
			const task_review = new TaskReview({
				root,
				file_io: _io,
				path_adapter: fixture.path_adapter(),
				crypto_adapter: new NodeCryptoAdapter(),
			});
			expect({ provider: execution.provider, completed: task_review.completed() }).toEqual({
				provider: "none",
				completed: false,
			});
		},
	);
});
