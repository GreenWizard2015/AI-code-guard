import "src/core/project-context/lint_project_context_creator";
import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { ReviewRunLock } from "src/core/support/task/review-agent/recovery/review_run_lock";
import { NodePathAdapter } from "src/node_path_adapter";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { ReviewRunLockProcessSignalFixture } from "tests/bridge/ts/core/support/task/review-agent/review_run_lock_process_signal_fixture";
import { ReviewRunLockAgentsScenario } from "tests/core/support/task/review-agent/recovery/review_run_lock_agents_scenario";

describe("review run lock agent ownership", () => {
	test("does not terminate an agent group without matching ownership", () => {
		const root = "/virtual/review-run-lock";
		const file_io = new InMemoryFileIO();
		const process_signal = new ReviewRunLockProcessSignalFixture(new Set(), new Set(), true, new Set());
		const lock_path = join(root, ".ai-code-guard", "review", ".review-run-lock");
		const crypto_adapter = new NodeCryptoAdapter();
		const lock = new ReviewRunLock({
			root: root,
			file_io: file_io,
			process_signal: process_signal,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: crypto_adapter,
			unique_token_adapter: crypto_adapter,
		});
		lock.try_acquire();
		const result = {
			terminated_signals: process_signal.termination_signals(),
			lock_exists: file_io.file(lock_path).path_exists(),
		};
		expect(result).toEqual({ terminated_signals: [], lock_exists: true });
	});

	test("leaves an abandoned group untouched when its leader identity is unavailable", () => {
		const root = "/virtual/review-run-lock";
		const lock_path = join(root, ".ai-code-guard", "review", ".review-run-lock");
		const file_io = new InMemoryFileIO();
		const agents_path = join(lock_path, "agents");
		file_io.create_directory(agents_path);
		file_io.file(join(lock_path, "owner")).write_text("999999999\nstale-owner\n");
		file_io.file(join(agents_path, "4321")).write_text("4321\nold-start\nold-boot\n");
		const unavailable_leader_signal = new ReviewRunLockProcessSignalFixture(new Set(), new Set(), true, new Set());
		const unavailable_leader_crypto = new NodeCryptoAdapter();
		const lock = new ReviewRunLock({
			root: root,
			file_io: file_io,
			process_signal: unavailable_leader_signal,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: unavailable_leader_crypto,
			unique_token_adapter: unavailable_leader_crypto,
		});
		lock.try_acquire();
		lock.release();
		const terminated_signals = unavailable_leader_signal.termination_signals();
		expect(terminated_signals).toEqual([]);
	});

	test("reclaims an orphaned group when a surviving member proves ownership", () => {
		const root = "/virtual/review-run-lock";
		const file_io = new InMemoryFileIO();
		const surviving_member_signal = new ReviewRunLockProcessSignalFixture(
			new Set(),
			new Set([4321]),
			true,
			new Set(["4321:review-run-token"]),
		);
		const surviving_member_crypto = new NodeCryptoAdapter();
		const scenario = new ReviewRunLockAgentsScenario(
			{
				root,
				file_io,
				process_signal: surviving_member_signal,
				path_adapter: new NodePathAdapter(),
				crypto_adapter: surviving_member_crypto,
				unique_token_adapter: surviving_member_crypto,
			},
			file_io,
		);
		const lock_options = scenario.seed_orphaned_group_with_survivor();
		const lock = new ReviewRunLock(lock_options);
		const acquired = lock.try_acquire();
		lock.release();
		const termination_count = surviving_member_signal.termination_signals().length;
		expect({ acquired, termination_count }).toEqual({ acquired: true, termination_count: 2 });
	});

	test("does not acquire the lock when verified termination fails", () => {
		const root = "/virtual/review-run-lock";
		const file_io = new InMemoryFileIO();
		const lock_path = join(root, ".ai-code-guard", "review", ".review-run-lock");
		const stat_fields = Array.from({ length: 19 }, () => "0");
		stat_fields.push("agent-start");
		file_io.seed_files(
			new Map([
				["/proc/4321/stat", `4321 (agent) ${stat_fields.join(" ")}\n`],
				["/proc/sys/kernel/random/boot_id", "current-boot\n"],
			]),
		);
		file_io.create_directory(lock_path);
		file_io.file(join(lock_path, "owner")).write_text("999999999\nstale-owner\n");
		file_io.create_directory(join(lock_path, "agents"));
		file_io.file(join(lock_path, "agents", "4321")).write_text("4321\nagent-start\ncurrent-boot\n");
		const process_signal = new ReviewRunLockProcessSignalFixture(new Set(), new Set([4321]), false, new Set());
		const process_crypto = new NodeCryptoAdapter();
		const lock = new ReviewRunLock({
			root,
			file_io,
			process_signal,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: process_crypto,
			unique_token_adapter: process_crypto,
		});

		expect(lock.try_acquire()).toBe(false);
	});

	test("retains the stale lock after termination fails", () => {
		const file_io = new InMemoryFileIO();
		const lock_path = join("/virtual/review-run-lock", ".ai-code-guard", "review", ".review-run-lock");
		file_io.seed_files(
			new Map([
				["/proc/4321/stat", `4321 (agent) ${Array.from({ length: 19 }, () => "0").join(" ")} agent-start\n`],
				["/proc/sys/kernel/random/boot_id", "current-boot\n"],
			]),
		);
		file_io.create_directory(lock_path);
		file_io.file(join(lock_path, "owner")).write_text("999999999\nstale-owner\n");
		file_io.create_directory(join(lock_path, "agents"));
		file_io.file(join(lock_path, "agents", "4321")).write_text("4321\nagent-start\ncurrent-boot\n");
		const process_signal = new ReviewRunLockProcessSignalFixture(new Set(), new Set([4321]), false, new Set());
		const process_crypto = new NodeCryptoAdapter();
		const lock = new ReviewRunLock({
			root: "/virtual/review-run-lock",
			file_io: file_io,
			process_signal: process_signal,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: process_crypto,
			unique_token_adapter: process_crypto,
		});
		lock.try_acquire();
		const stale_entries = file_io.list_entries(join("/virtual/review-run-lock", ".ai-code-guard", "review"));
		const retained = stale_entries.some((entry) => entry.name.startsWith(".review-run-lock.stale."));

		expect(retained).toBe(true);
	});

	test("retains the agent identity after termination fails", () => {
		const root = "/virtual/review-run-lock";
		const file_io = new InMemoryFileIO();
		const process_signal = new ReviewRunLockProcessSignalFixture(new Set(), new Set([4321]), false, new Set());
		const process_crypto = new NodeCryptoAdapter();
		const scenario = new ReviewRunLockAgentsScenario(
			{
				root,
				file_io,
				process_signal,
				path_adapter: new NodePathAdapter(),
				crypto_adapter: process_crypto,
				unique_token_adapter: process_crypto,
			},
			file_io,
		);
		const lock_options = scenario.seed_agent_with_failed_termination();
		const lock = new ReviewRunLock(lock_options);
		lock.try_acquire();
		const stale_entries = file_io.list_entries(join(root, ".ai-code-guard", "review"));
		const agent_identity_retained = stale_entries.some(
			(entry) =>
				entry.name.startsWith(".review-run-lock.stale.") &&
				file_io.file(join(root, ".ai-code-guard", "review", entry.name, "agents", "4321")).path_exists(),
		);
		expect(agent_identity_retained).toBe(true);
	});
});
