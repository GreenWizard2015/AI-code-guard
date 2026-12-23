import { throws } from "node:assert/strict";
import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import type { ProcessLivenessContract } from "src/analysis_protocols";
import "src/core/project-context/lint_project_context_creator";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeProcessSignal } from "src/core/support/task/node_process_signal";
import { TaskPublicationOwner } from "src/core/support/task/publication/task_publication_owner";
import { TaskPublicationRecoveryClaim } from "src/core/support/task/publication/task_publication_recovery_claim";
import { NodePathAdapter } from "src/node_path_adapter";
import "src/lint_stage_timer";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { InterleavingFileIO } from "tests/core/support/task/publication/interleaving-file-io";

describe("task publication claim recovery", () => {
	test("publishes one fully initialized recovery claim under an interleaving contender", () => {
		const claim_path = "/virtual/task-publication/recovery";
		const io = new InterleavingFileIO(claim_path);
		io.create_directory("/virtual/task-publication");
		const process_liveness = new NodeProcessSignal(process, io, process.platform);
		const first = new TaskPublicationRecoveryClaim({
			lock_path: "/virtual/task-publication/lock",
			claim_path: claim_path,
			owner_token: "first",
			file_io: io,
			process_liveness: process_liveness,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		const second = new TaskPublicationRecoveryClaim({
			lock_path: "/virtual/task-publication/lock",
			claim_path: claim_path,
			owner_token: "second",
			file_io: io,
			process_liveness: process_liveness,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		io.set_interleave(() => second.claim());
		throws(() => first.claim(), "Task publication recovery claim failed");

		const owner_lines = io.file(join(claim_path, "owner")).file_text().split("\n");
		expect({
			owner_prefix: owner_lines.slice(0, 2),
			owner_line_count: owner_lines.length,
			trailing_separator: owner_lines.at(-1),
		}).toEqual({
			owner_prefix: [String(process.pid), "second"],
			owner_line_count: 5,
			trailing_separator: "",
		});
	});

	test("does not remove a replacement recovery claim after a stale-owner check", () => {
		const claim_path = "/virtual/task-publication/recovery";
		const io = new InMemoryFileIO();
		io.create_directory("/virtual/task-publication");
		io.create_directory(claim_path);
		io.file(join(claim_path, "owner")).write_text("999999999\nstale-owner\n");
		let interleave = true;
		/** Responsibilities: _replacement claim reentrancy_. **/
		function claim_replacement(): void {
			replacement.claim();
		}
		const node_signal = new NodeProcessSignal(process, io, process.platform);
		const process_liveness: ProcessLivenessContract = {
			pid_exists: (process_id) => {
				if (interleave) {
					interleave = false;
					claim_replacement();
				}
				if (process_id.value === 999999999) {
					return false;
				}
				return node_signal.pid_exists(process_id);
			},
		};
		const first = new TaskPublicationRecoveryClaim({
			lock_path: "/virtual/task-publication/lock",
			claim_path: claim_path,
			owner_token: "first",
			file_io: io,
			process_liveness: process_liveness,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		const replacement = new TaskPublicationRecoveryClaim({
			lock_path: "/virtual/task-publication/lock",
			claim_path: claim_path,
			owner_token: "replacement",
			file_io: io,
			process_liveness: process_liveness,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		const owner_resource = io.file(join(claim_path, "owner"));
		expect(() => first.claim()).toThrow(
			"Task publication lock recovery is already in progress: /virtual/task-publication/lock",
		);
		expect(
			owner_resource
				.file_text()
				.split("\n")
				.filter((line) => line.length > 0),
		).toEqual([String(process.pid), "replacement"]);
	});

	test("does not delete a replacement claim installed after stale-owner comparison", async () => {
		const claim_path = "/virtual/task-publication/recovery";
		const io = new InterleavingFileIO(claim_path);
		io.seed_stale_claim("999999999\nstale-owner\n");
		const process_liveness: ProcessLivenessContract = {
			pid_exists: (process_id) => process_id.value === process.pid,
		};
		const contender_a = new TaskPublicationRecoveryClaim({
			lock_path: "/virtual/task-publication/lock",
			claim_path: claim_path,
			owner_token: "contender-a",
			file_io: io,
			process_liveness: process_liveness,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		const contender_b = new TaskPublicationRecoveryClaim({
			lock_path: "/virtual/task-publication/lock",
			claim_path: claim_path,
			owner_token: "contender-b",
			file_io: io,
			process_liveness: process_liveness,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		let owner_after_a_claim = "";
		io.set_move_interleave(() => {
			contender_a.claim();
			owner_after_a_claim = io.file(join(claim_path, "owner")).file_text();
		});
		const claim_outcome = await Promise.resolve()
			.then(() => contender_b.claim())
			.then(
				() => "",
				(failure: Error) => failure.message,
			);
		const final_owner = io.file(join(claim_path, "owner")).file_text();
		expect({
			claim_outcome,
			owner_after_a_claim,
			final_owner,
			final_owner_identity: final_owner.split("\n").slice(0, 2),
		}).toEqual({
			claim_outcome: "Task publication lock recovery is already in progress: /virtual/task-publication/lock",
			owner_after_a_claim: final_owner,
			final_owner,
			final_owner_identity: [String(process.pid), "contender-a"],
		});
	});

	test("refuses to reclaim an ownerless directory", () => {
		const claim_path = "/virtual/task-publication/recovery";
		const io = new InterleavingFileIO(claim_path);
		io.create_directory("/virtual/task-publication");
		io.create_directory(claim_path);
		const process_liveness: ProcessLivenessContract = { pid_exists: () => false };
		const contender = new TaskPublicationRecoveryClaim({
			lock_path: "/virtual/task-publication/lock",
			claim_path: claim_path,
			owner_token: "contender",
			file_io: io,
			process_liveness: process_liveness,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		let move_boundary_reached = false;
		io.set_move_interleave(() => {
			move_boundary_reached = true;
		});

		expect(() => contender.claim()).toThrow("Task publication lock recovery is already in progress");
		expect({ move_boundary_reached, entries: io.list_entries(claim_path) }).toEqual({
			move_boundary_reached: false,
			entries: [],
		});
	});

	test("does not treat a reused PID as the publication lock owner", () => {
		const pid = process.pid;
		const boot_id = "test-boot";
		const file_io = new InMemoryFileIO();
		file_io.seed_files(
			new Map([
				[`/proc/${pid}/stat`, `1 (node) ${Array.from({ length: 19 }, () => "0").join(" ")} current-start\n`],
				["/proc/sys/kernel/random/boot_id", `${boot_id}\n`],
			]),
		);
		const owner = new TaskPublicationOwner({
			pid: pid,
			transaction: "",
			token: "token",
			process_identity: `${pid}\nold-start\n${boot_id}\n`,
			file_io: file_io,
			path_adapter: new NodePathAdapter(),
		});

		expect(owner.live()).toBe(false);
	});
});
