import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { BoundaryFailureCategory } from "src/analysis_protocols";
import type { OwnedProcessGroup, ProcessGroupReference, ProcessSignalContract } from "src/analysis_protocols";
import "src/core/project-context/lint_project_context_creator";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { ReviewRecoveryClaim } from "src/core/support/task/review-agent/recovery/review_recovery_claim";
import { ReviewRunLock } from "src/core/support/task/review-agent/recovery/review_run_lock";
import { BoundaryFailureClassifier } from "src/io/boundary_failure_classifier";
import { SYSTEM_FAILURE_CODES } from "src/io/constants";
import { NodePathAdapter } from "src/node_path_adapter";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { ReviewRunLockProcessSignalFixture } from "tests/bridge/ts/core/support/task/review-agent/review_run_lock_process_signal_fixture";
import { ReviewRecoveryClaimRaceScenario } from "tests/core/support/task/review-agent/recovery/review_recovery_claim_race_scenario";
import { ReviewClaimInterleavingFileIO } from "tests/core/support/task/review-agent/review-claim-interleaving-file-io";

describe("review recovery claim", () => {
	test("classifies system failures", () => {
		const classifier = new BoundaryFailureClassifier(["ENOENT"]);

		expect(classifier.check("ENOENT: missing path", BoundaryFailureCategory.System)).toBe(true);
	});

	test("recognizes that a recovery lock PID belongs to a different process incarnation", () => {
		const root = "/virtual/review-recovery-claim";
		const file_io = new InMemoryFileIO();
		const recovery_path = join(root, ".ai-code-guard", "review", ".review-run-lock.recovery");
		const boot_id = "test-boot";
		file_io.seed_files(
			new Map([
				[`/proc/${process.pid}/stat`, `1 (node) ${Array.from({ length: 19 }, () => "0").join(" ")} current-start\n`],
				["/proc/sys/kernel/random/boot_id", `${boot_id}\n`],
			]),
		);
		file_io.create_directory(recovery_path);
		file_io.file(join(recovery_path, "owner")).write_text(`${process.pid}\nrecovery-token\nold-start\n${boot_id}\n`);
		const process_signal = new ReviewRunLockProcessSignalFixture(new Set([process.pid]), new Set(), true, new Set());
		const crypto_adapter = new NodeCryptoAdapter();
		const lock = new ReviewRunLock({
			root: root,
			file_io: file_io,
			process_signal: process_signal,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: crypto_adapter,
			unique_token_adapter: crypto_adapter,
		});
		const acquired = lock.try_acquire();
		lock.release();

		expect(acquired).toBe(true);
	});

	test("allows only one contender to acquire during a stale-owner check", () => {
		const root = "/virtual/review-recovery-claim";
		const claim_path = join(root, ".ai-code-guard", "review", ".review-run-lock.recovery");
		const file_io = new ReviewClaimInterleavingFileIO(claim_path);
		const crypto_adapter = new NodeCryptoAdapter();
		const scenario = new ReviewRecoveryClaimRaceScenario({
			path: claim_path,
			file_io,
			process_signal: new ReviewRunLockProcessSignalFixture(new Set(), new Set(), true, new Set()),
			failure_classification: new BoundaryFailureClassifier(SYSTEM_FAILURE_CODES),
			path_adapter: new NodePathAdapter(),
			crypto_adapter,
			unique_token_adapter: crypto_adapter,
		});
		const claim_options = scenario.claim_options();
		let replacement_acquired = false;
		const initial_claim = new ReviewRecoveryClaim(claim_options);
		file_io.register_contender(claim_path, initial_claim);
		file_io.before_stale_claim_move(() => {
			const replacement_claim = new ReviewRecoveryClaim(claim_options);
			replacement_acquired = replacement_claim.claim();
		});
		const contender_claim = new ReviewRecoveryClaim(claim_options);
		const contender_acquired = contender_claim.claim();
		const claims_acquired =
			Number(file_io.contender_acquired(claim_path)) + Number(replacement_acquired) + Number(contender_acquired);
		expect(claims_acquired).toBe(1);
	});

	test("preserves a replacement claim acquired during a stale-owner check", () => {
		const root = "/virtual/review-recovery-claim";
		const claim_path = join(root, ".ai-code-guard", "review", ".review-run-lock.recovery");
		const file_io = new ReviewClaimInterleavingFileIO(claim_path);
		file_io.create_directory(claim_path);
		const owner_path = join(claim_path, "owner");
		file_io.file(owner_path).write_text("999999999\nstale-owner\n");
		let replacement_owner = "";
		const race_signal: ProcessSignalContract = {
			pid_exists: (): boolean => false,
			group_exists: (_group: ProcessGroupReference): boolean => false,
			group_contains_token: (_ownership: OwnedProcessGroup): boolean => false,
			terminate_owned_group: (_ownership: OwnedProcessGroup): boolean => false,
			terminate_group: (_group: ProcessGroupReference): boolean => true,
		};
		const file_crypto = new NodeCryptoAdapter();
		file_io.before_stale_claim_move(() => {
			const replacement_claim = new ReviewRecoveryClaim({
				path: claim_path,
				file_io: file_io,
				process_signal: race_signal,
				failure_classification: new BoundaryFailureClassifier(SYSTEM_FAILURE_CODES),
				path_adapter: new NodePathAdapter(),
				crypto_adapter: file_crypto,
				unique_token_adapter: file_crypto,
			});
			replacement_claim.claim();
			replacement_owner = file_io.file(owner_path).file_text();
		});
		const contender = new ReviewRecoveryClaim({
			path: claim_path,
			file_io: file_io,
			process_signal: race_signal,
			failure_classification: new BoundaryFailureClassifier(SYSTEM_FAILURE_CODES),
			path_adapter: new NodePathAdapter(),
			crypto_adapter: file_crypto,
			unique_token_adapter: file_crypto,
		});
		contender.claim();
		expect(file_io.file(owner_path).file_text()).toBe(replacement_owner);
	});

	test("does not remove a live claim installed after the final stale-owner check", () => {
		const root = "/virtual/review-recovery-claim";
		const claim_path = join(root, ".ai-code-guard", "review", ".review-run-lock.recovery");
		const file_io = new ReviewClaimInterleavingFileIO(claim_path);
		file_io.create_directory(claim_path);
		file_io.file(join(claim_path, "owner")).write_text("999999999\nstale-owner\n");
		const owner_path = join(claim_path, "owner");
		let replacement_acquired = false;
		let replacement_owner = "";
		const race_signal: ProcessSignalContract = {
			pid_exists: (): boolean => false,
			group_exists: (_group: ProcessGroupReference): boolean => false,
			group_contains_token: (_ownership: OwnedProcessGroup): boolean => false,
			terminate_owned_group: (_ownership: OwnedProcessGroup): boolean => false,
			terminate_group: (_group: ProcessGroupReference): boolean => true,
		};
		file_io.before_stale_claim_move(() => {
			const replacement_crypto = new NodeCryptoAdapter();
			const replacement_claim = new ReviewRecoveryClaim({
				path: claim_path,
				file_io: file_io,
				process_signal: race_signal,
				failure_classification: new BoundaryFailureClassifier(SYSTEM_FAILURE_CODES),
				path_adapter: new NodePathAdapter(),
				crypto_adapter: replacement_crypto,
				unique_token_adapter: replacement_crypto,
			});
			replacement_acquired = replacement_claim.claim();
			replacement_owner = file_io.file(owner_path).file_text();
		});
		const contender_crypto = new NodeCryptoAdapter();
		const contender_b_claim = new ReviewRecoveryClaim({
			path: claim_path,
			file_io: file_io,
			process_signal: race_signal,
			failure_classification: new BoundaryFailureClassifier(SYSTEM_FAILURE_CODES),
			path_adapter: new NodePathAdapter(),
			crypto_adapter: contender_crypto,
			unique_token_adapter: contender_crypto,
		});
		const contender_b_acquired = contender_b_claim.claim();
		expect({
			claims_acquired: Number(replacement_acquired) + Number(contender_b_acquired),
			replacement_owner_recorded: replacement_acquired && replacement_owner.length > 0,
			final_owner_matches_replacement: file_io.file(owner_path).file_text() === replacement_owner,
		}).toEqual({
			claims_acquired: 1,
			replacement_owner_recorded: true,
			final_owner_matches_replacement: true,
		});
	});

	test("refuses to reclaim an ownerless directory", () => {
		const root = "/virtual/review-recovery-claim";
		const claim_path = join(root, ".ai-code-guard", "review", ".review-run-lock.recovery");
		const race_file_io = new ReviewClaimInterleavingFileIO(claim_path);
		race_file_io.create_directory(claim_path);
		const race_process_signal: ProcessSignalContract = {
			pid_exists: (): boolean => false,
			group_exists: (_group: ProcessGroupReference): boolean => false,
			group_contains_token: (_ownership: OwnedProcessGroup): boolean => false,
			terminate_owned_group: (_ownership: OwnedProcessGroup): boolean => false,
			terminate_group: (_group: ProcessGroupReference): boolean => true,
		};
		const failure_classification = new BoundaryFailureClassifier(SYSTEM_FAILURE_CODES);
		const contender_crypto = new NodeCryptoAdapter();
		const contender = new ReviewRecoveryClaim({
			path: claim_path,
			file_io: race_file_io,
			process_signal: race_process_signal,
			failure_classification: failure_classification,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: contender_crypto,
			unique_token_adapter: contender_crypto,
		});
		let move_boundary_reached = false;
		race_file_io.before_stale_claim_move(() => {
			move_boundary_reached = true;
		});

		const result = {
			acquired: contender.claim(),
			move_boundary_reached,
			claim_directory_empty: race_file_io.list_entries(claim_path).length === 0,
		};
		expect(result).toEqual({ acquired: false, move_boundary_reached: false, claim_directory_empty: true });
	});

	test("retains stale metadata while an unverified agent group remains alive", () => {
		const root = "/virtual/review-recovery-claim";
		const file_io = new InMemoryFileIO();
		const lock_path = join(root, ".ai-code-guard", "review", ".review-run-lock");
		const agents_path = join(lock_path, "agents");
		file_io.create_directory(agents_path);
		file_io.file(join(lock_path, "owner")).write_text("999999999\nstale-owner\n");
		file_io.file(join(agents_path, "4321")).write_text("4321\nold-start\nold-boot\n");
		const process_signal = new ReviewRunLockProcessSignalFixture(new Set(), new Set([4321]), true, new Set());
		const crypto_adapter = new NodeCryptoAdapter();
		const lock = new ReviewRunLock({
			root: root,
			file_io: file_io,
			process_signal: process_signal,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: crypto_adapter,
			unique_token_adapter: crypto_adapter,
		});
		const acquired = lock.try_acquire();
		const stale_paths = file_io
			.list_entries(join(root, ".ai-code-guard", "review"))
			.filter((entry) => entry.name.startsWith(".review-run-lock.stale."));

		expect({
			acquired,
			stale_lock_retained: stale_paths.length === 1,
			agent_identity_retained: stale_paths.some((entry) =>
				file_io.file(join(root, ".ai-code-guard", "review", entry.name, "agents", "4321")).path_exists(),
			),
			terminated: process_signal.termination_signals(),
		}).toEqual({ acquired: false, stale_lock_retained: true, agent_identity_retained: true, terminated: [] });
	});
});
