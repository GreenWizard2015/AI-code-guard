import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { REVIEW_STAGES } from "src/constants";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { TaskReviewAgent } from "src/core/support/task/reporting/workspace/review/task_review_agent";
import { NodePathAdapter } from "src/node_path_adapter";
import { ReviewAgentProcessLifecycleFixture } from "tests/bridge/ts/core/review-agent/review-agent-process-lifecycle-fixture";
import { StubReviewHooks } from "tests/bridge/ts/core/review-agent/stub-review-hooks";
import { TaskReportingMemoryFixture } from "tests/bridge/ts/core/support/task-reporting-memory-fixture";
import { PROJECT_ROOT } from "tests/core/constants";
import { ParallelReviewRunner } from "tests/core/support/task/reporting/workspace/review/parallel-review-runner";

describe("parallel task review agent", () => {
	test("runs five concurrent provider requests with stage-specific prefixes", async () => {
		const fixture_factory = new TaskReportingMemoryFixture();
		const fixture = fixture_factory.create(new Map([["source.ts", "export const source = true;\n"]]));
		const { _root, _file_io: io } = fixture;
		const runner = new ParallelReviewRunner(io);
		const crypto_adapter = new NodeCryptoAdapter();
		await runner.run_review(
			() =>
				new TaskReviewAgent({
					root: _root,
					reporting_root: PROJECT_ROOT,
					node_runtime_adapter: new NodeRuntimeAdapter(),
					path_adapter: new NodePathAdapter(),
					agent_catalog: runner,
					hooks: new StubReviewHooks(),
					hook_command: "/tools/tsx",
					hook_file: "/tools/agent-hooks.ts",
					identity: {
						file_io: io,
						crypto_adapter: crypto_adapter,
						unique_token_adapter: crypto_adapter,
					},
					runtime: { adapter: new ReviewAgentProcessLifecycleFixture() },
				}),
		);
		const result = runner.snapshot(_root);
		expect(result).toEqual({
			initial_prefixes: REVIEW_STAGES.map((stage) => stage.prefix).sort(),
			max_parallel_active: 5,
			parallel_file: false,
		});
	});

	test("force review starts when open findings already exist", async () => {
		const fixture_factory = new TaskReportingMemoryFixture();
		const fixture = fixture_factory.create();
		const { _root, _file_io: io } = fixture;
		io.create_directory(join(_root, ".ai-code-guard", "review"));
		io.file(join(_root, ".ai-code-guard", "review", "open-finding.md")).write_text("# Open finding\n");
		const runner = new ParallelReviewRunner(io);
		const crypto_adapter = new NodeCryptoAdapter();
		const agent = new TaskReviewAgent({
			root: _root,
			reporting_root: PROJECT_ROOT,
			node_runtime_adapter: new NodeRuntimeAdapter(),
			path_adapter: new NodePathAdapter(),
			agent_catalog: runner,
			hooks: new StubReviewHooks(),
			hook_command: "/tools/tsx",
			hook_file: "/tools/agent-hooks.ts",
			identity: {
				file_io: io,
				crypto_adapter: crypto_adapter,
				unique_token_adapter: crypto_adapter,
			},
			runtime: { adapter: new ReviewAgentProcessLifecycleFixture() },
		});
		await agent.run_parallel("codex", { force_review: true, review_stages: [] });
		expect(runner.initial_review_count()).toBe(5);
	});

	test("starts the first review run", async () => {
		const fixture_factory = new TaskReportingMemoryFixture();
		const fixture = fixture_factory.create();
		const { _root, _file_io: io } = fixture;
		const runner = new ParallelReviewRunner(io);
		const crypto_adapter = new NodeCryptoAdapter();
		const agent = new TaskReviewAgent({
			root: _root,
			reporting_root: PROJECT_ROOT,
			node_runtime_adapter: new NodeRuntimeAdapter(),
			path_adapter: new NodePathAdapter(),
			agent_catalog: runner,
			hooks: new StubReviewHooks(),
			hook_command: "/tools/tsx",
			hook_file: "/tools/agent-hooks.ts",
			identity: {
				file_io: io,
				crypto_adapter: crypto_adapter,
				unique_token_adapter: crypto_adapter,
			},
			runtime: { adapter: new ReviewAgentProcessLifecycleFixture() },
		});
		const result = await agent.run_parallel("codex", {
			force_review: false,
			review_stages: [],
		});
		expect(result.provider).toBe("codex");
	});

	test("waits for every review stage to settle after a stage failure", async () => {
		const fixture_factory = new TaskReportingMemoryFixture();
		const fixture = fixture_factory.create();
		const { _root, _file_io: io } = fixture;
		const runner = new ParallelReviewRunner(io);
		const crypto_adapter = new NodeCryptoAdapter();
		runner.reject_on_prefix("review-abstractions-");
		const agent = new TaskReviewAgent({
			root: _root,
			reporting_root: PROJECT_ROOT,
			node_runtime_adapter: new NodeRuntimeAdapter(),
			path_adapter: new NodePathAdapter(),
			agent_catalog: runner,
			hooks: new StubReviewHooks(),
			hook_command: "/tools/tsx",
			hook_file: "/tools/agent-hooks.ts",
			identity: {
				file_io: io,
				crypto_adapter: crypto_adapter,
				unique_token_adapter: crypto_adapter,
			},
			runtime: { adapter: new ReviewAgentProcessLifecycleFixture() },
		});

		const result = await agent.run_parallel("codex", {
			force_review: false,
			review_stages: [],
		});
		const expected_completed_stages = [
			"review-abstractions-",
			"review-algorithms-",
			"review-boundaries-",
			"review-data-lifecycle-",
			"review-tests-",
		];
		expect({ provider: result.provider, completed: runner.completed_prefixes() }).toEqual({
			provider: "none",
			completed: expected_completed_stages,
		});
	});

	test("releases the run lock after a stage failure", async () => {
		const fixture_factory = new TaskReportingMemoryFixture();
		const fixture = fixture_factory.create();
		const { _root, _file_io: io } = fixture;
		const failing_runner = new ParallelReviewRunner(io);
		const crypto_adapter = new NodeCryptoAdapter();
		failing_runner.reject_on_prefix("review-abstractions-");
		const failing_agent = new TaskReviewAgent({
			root: _root,
			reporting_root: PROJECT_ROOT,
			node_runtime_adapter: new NodeRuntimeAdapter(),
			path_adapter: new NodePathAdapter(),
			agent_catalog: failing_runner,
			hooks: new StubReviewHooks(),
			hook_command: "/tools/tsx",
			hook_file: "/tools/agent-hooks.ts",
			identity: {
				file_io: io,
				crypto_adapter: crypto_adapter,
				unique_token_adapter: crypto_adapter,
			},
			runtime: { adapter: new ReviewAgentProcessLifecycleFixture() },
		});
		await failing_agent.run_parallel("codex", { force_review: false, review_stages: [] });

		const retry_runner = new ParallelReviewRunner(io);
		const retry_agent = new TaskReviewAgent({
			root: _root,
			reporting_root: PROJECT_ROOT,
			node_runtime_adapter: new NodeRuntimeAdapter(),
			path_adapter: new NodePathAdapter(),
			agent_catalog: retry_runner,
			hooks: new StubReviewHooks(),
			hook_command: "/tools/tsx",
			hook_file: "/tools/agent-hooks.ts",
			identity: {
				file_io: io,
				crypto_adapter: crypto_adapter,
				unique_token_adapter: crypto_adapter,
			},
			runtime: { adapter: new ReviewAgentProcessLifecycleFixture() },
		});
		const retry = await retry_agent.run_parallel("codex", { force_review: true, review_stages: [] });

		expect({ provider: retry.provider, stages: retry_runner.initial_review_count() }).toEqual({
			provider: "codex",
			stages: REVIEW_STAGES.length,
		});
	});

	test("rejects a second review run while the first run is active", async () => {
		const fixture_factory = new TaskReportingMemoryFixture();
		const fixture = fixture_factory.create();
		const { _root, _file_io: io } = fixture;
		const runner = new ParallelReviewRunner(io);
		const crypto_adapter = new NodeCryptoAdapter();
		const agent = new TaskReviewAgent({
			root: _root,
			reporting_root: PROJECT_ROOT,
			node_runtime_adapter: new NodeRuntimeAdapter(),
			path_adapter: new NodePathAdapter(),
			agent_catalog: runner,
			hooks: new StubReviewHooks(),
			hook_command: "/tools/tsx",
			hook_file: "/tools/agent-hooks.ts",
			identity: {
				file_io: io,
				crypto_adapter: crypto_adapter,
				unique_token_adapter: crypto_adapter,
			},
			runtime: { adapter: new ReviewAgentProcessLifecycleFixture() },
		});
		const first_run = agent.run_parallel("codex", {
			force_review: false,
			review_stages: [],
		});
		const second_result = await agent.run_parallel("codex", {
			force_review: false,
			review_stages: [],
		});
		const first_result = await first_run;
		expect({ first: first_result.provider, second: second_result.provider }).toEqual({
			first: "codex",
			second: "none",
		});
	});
});
