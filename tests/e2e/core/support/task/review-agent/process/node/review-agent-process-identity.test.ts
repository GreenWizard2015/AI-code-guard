import { constants } from "node:os";
import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { ReviewAgentProcess } from "src/core/support/task/review-agent/process/node/review_agent_process";
import { NodePathAdapter } from "src/node_path_adapter";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { ReviewAgentProcessLifecycleFixture } from "tests/bridge/ts/core/review-agent/review-agent-process-lifecycle-fixture";
import { ReviewAgentProcessIdentityFixture } from "tests/e2e/core/support/task/review-agent/process/node/review_agent_process_identity_fixture";

describe("review agent process identity", () => {
	test("cleans a live descendant with the persisted ownership token", async () => {
		const pid = 4321;
		const fixture = new ReviewAgentProcessIdentityFixture(new InMemoryFileIO(), pid);
		fixture.seed_owned_process();
		const { file_io, spawner, platform, process_signal } = fixture.process_dependencies("linux");
		const agent = new ReviewAgentProcess({
			file_io,
			spawner,
			platform,
			process_signal,
			path_adapter: new NodePathAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			runtime_adapter: new ReviewAgentProcessLifecycleFixture(),
		});
		const completion = agent.run_async({ command: "codex", arguments_list: [], root: "/virtual/review-process-token" });
		fixture.seed_descendant_token(fixture.spawned_token());
		fixture.finish_child();
		await completion;
		const signals = fixture.termination_signals();

		expect({
			signal_count: signals.length,
			first_pid_signal: signals.at(0) ?? null,
			termination_signal: signals.at(1) ?? null,
			second_pid_signal: signals.at(2) ?? null,
			kill_signal: signals.at(3) ?? null,
			identity_removed: fixture.identity_removed(),
			process_group_live: fixture.process_group_live(),
		}).toEqual({
			signal_count: 4,
			first_pid_signal: -pid,
			termination_signal: constants.signals.SIGTERM,
			second_pid_signal: -pid,
			kill_signal: constants.signals.SIGKILL,
			identity_removed: true,
			process_group_live: false,
		});
	});
	test("refuses to signal a process group without the persisted ownership token", () => {
		const pid = 4321;
		const fixture = new ReviewAgentProcessIdentityFixture(new InMemoryFileIO(), pid);
		fixture.seed_owned_process();
		fixture.seed_descendant_token("other-process-token");
		const { file_io, spawner, platform, process_signal } = fixture.process_dependencies("linux");
		const agent = new ReviewAgentProcess({
			file_io,
			spawner,
			platform,
			process_signal,
			path_adapter: new NodePathAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			runtime_adapter: new ReviewAgentProcessLifecycleFixture(),
		});
		const registration_error = agent.persist(fixture.process_execution("unmatched-token"));
		const identity_persisted = fixture.identity_file_exists();
		const terminated = process_signal.terminate_owned_group({ id: pid, token: "unmatched-token" });
		const sent_termination_signal = fixture.termination_signals().includes(constants.signals.SIGTERM);

		expect({ registration_error, identity_persisted, terminated, sent_termination_signal }).toEqual({
			registration_error: "",
			identity_persisted: true,
			terminated: false,
			sent_termination_signal: false,
		});
	});
});
