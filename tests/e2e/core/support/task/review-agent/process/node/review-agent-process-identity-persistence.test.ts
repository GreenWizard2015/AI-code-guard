import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { ReviewAgentProcess } from "src/core/support/task/review-agent/process/node/review_agent_process";
import { NodePathAdapter } from "src/node_path_adapter";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { ReviewAgentProcessLifecycleFixture } from "tests/bridge/ts/core/review-agent/review-agent-process-lifecycle-fixture";
import { ReviewAgentProcessIdentityFixture } from "tests/e2e/core/support/task/review-agent/process/node/review_agent_process_identity_fixture";

describe("review agent process identity", () => {
	test("persists child identity through the supplied filesystem", () => {
		const fixture = new ReviewAgentProcessIdentityFixture(
			new InMemoryFileIO(),
			4321,
			4322,
			"/virtual/review-process-io",
		);
		fixture.seed_process_identity();
		const dependencies = fixture.process_dependencies(process.platform);
		const agent = new ReviewAgentProcess({
			file_io: dependencies.file_io,
			spawner: dependencies.spawner,
			platform: dependencies.platform,
			process_signal: dependencies.process_signal,
			path_adapter: new NodePathAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			runtime_adapter: new ReviewAgentProcessLifecycleFixture(),
		});
		const failure = agent.persist(fixture.process_execution("test-token"));

		expect({
			failure,
			persisted: fixture.identity_file_exists(),
			ownership_token: fixture.persisted_token().includes("test-token"),
		}).toEqual({ failure: "", persisted: true, ownership_token: true });
	});

	test("persists the spawned process ownership token", async () => {
		const fixture = new ReviewAgentProcessIdentityFixture(new InMemoryFileIO());
		fixture.seed_owned_process();
		const dependencies = fixture.process_dependencies("linux");
		const agent = new ReviewAgentProcess({
			file_io: dependencies.file_io,
			spawner: dependencies.spawner,
			platform: dependencies.platform,
			process_signal: dependencies.process_signal,
			path_adapter: new NodePathAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			runtime_adapter: new ReviewAgentProcessLifecycleFixture(),
		});
		const result = agent.run_async({ command: "codex", arguments_list: [], root: "/virtual/review-process-token" });
		const spawned_token = fixture.spawned_token();
		const spawned_token_is_uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u.test(spawned_token);
		const persisted_token = fixture.persisted_token();
		fixture.seed_descendant_token(spawned_token);
		fixture.finish_child();
		const completed = await result;

		expect({ spawned_token_is_uuid, persisted_token, exit_code: completed.exit_code }).toEqual({
			spawned_token_is_uuid: true,
			persisted_token: spawned_token,
			exit_code: 0,
		});
	});
});
