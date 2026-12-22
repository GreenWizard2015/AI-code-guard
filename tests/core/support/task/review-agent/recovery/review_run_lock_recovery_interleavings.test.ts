import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodePathAdapter } from "src/node_path_adapter";
import { ReviewRunLock } from "src/core/support/task/review-agent/recovery/review_run_lock";
import "src/core/project-context/lint_project_context_creator";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { ReviewRunLockProcessSignalFixture } from "tests/bridge/ts/core/support/task/review-agent/review_run_lock_process_signal_fixture";
import { ReviewLockAcquisitionInterleavingScenario } from "tests/core/support/task/review-agent/review_lock_acquisition_interleaving_scenario";
import { ReviewRunLockInterleavingsScenario } from "tests/core/support/task/review-agent/recovery/review_run_lock_interleavings_scenario";

describe("review run lock recovery interleavings", () => {
	test("preserves stale ownership while a contender is blocked", () => {
		const root = "/virtual/review-run-lock";
		const file_io = new ReviewLockAcquisitionInterleavingScenario(root, new InMemoryFileIO());
		const process_signal = new ReviewRunLockProcessSignalFixture(new Set([process.pid]), new Set(), true, new Set());
		const crypto_adapter = new NodeCryptoAdapter();
		const lock_options = {
			root,
			file_io,
			process_signal,
			path_adapter: new NodePathAdapter(),
			crypto_adapter,
			unique_token_adapter: crypto_adapter,
		};
		const recovery_lock = new ReviewRunLock(lock_options);
		const contender_lock = new ReviewRunLock(lock_options);
		const scenario = new ReviewRunLockInterleavingsScenario(lock_options, file_io);
		scenario.observe_blocked_contender(contender_lock);
		recovery_lock.try_acquire();
		recovery_lock.release();
		expect({
			contender_acquired: scenario.contender_acquired(),
			stale_owner_unchanged: scenario.stale_owner_unchanged(),
		}).toEqual({
			contender_acquired: false,
			stale_owner_unchanged: true,
		});
	});

	test("publishes and releases the recovery claim around stale-lock recovery", () => {
		const root = "/virtual/review-run-lock";
		const file_io = new ReviewLockAcquisitionInterleavingScenario(root, new InMemoryFileIO());
		const recovery_path = join(root, ".ai-code-guard", "review", ".review-run-lock.recovery");
		const process_signal = new ReviewRunLockProcessSignalFixture(new Set([process.pid]), new Set(), true, new Set());
		const crypto_adapter = new NodeCryptoAdapter();
		const recovery_lock = new ReviewRunLock({
			root: root,
			file_io: file_io,
			process_signal: process_signal,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: crypto_adapter,
			unique_token_adapter: crypto_adapter,
		});
		const acquired = recovery_lock.try_acquire();
		const claim_published = file_io.recovery_claim_published();
		recovery_lock.release();
		const claim_released = !file_io.file(recovery_path).path_exists();

		expect({ acquired, claim_published, claim_released }).toEqual({
			acquired: true,
			claim_published: true,
			claim_released: true,
		});
	});

	test("rejects a contender during stale-path retirement", () => {
		const root = "/virtual/review-run-lock";
		const file_io = new ReviewLockAcquisitionInterleavingScenario(root, new InMemoryFileIO());
		const process_signal = new ReviewRunLockProcessSignalFixture(new Set([process.pid]), new Set(), true, new Set());
		const crypto_adapter = new NodeCryptoAdapter();
		const path_adapter = new NodePathAdapter();
		const recovery_lock = new ReviewRunLock({
			root,
			file_io,
			process_signal,
			path_adapter,
			crypto_adapter,
			unique_token_adapter: crypto_adapter,
		});
		const contender_lock = new ReviewRunLock({
			root,
			file_io,
			process_signal,
			path_adapter,
			crypto_adapter,
			unique_token_adapter: crypto_adapter,
		});
		let contender_acquired = true;
		file_io.observe_recovery_claim(() => {
			contender_acquired = contender_lock.try_acquire();
		});
		recovery_lock.try_acquire();
		recovery_lock.release();

		expect({ contender_acquired, claim_published: file_io.recovery_claim_published() }).toEqual({
			contender_acquired: false,
			claim_published: true,
		});
	});

	test("retires stale paths before publishing the replacement lock", () => {
		const root = "/virtual/review-run-lock";
		const file_io = new ReviewLockAcquisitionInterleavingScenario(root, new InMemoryFileIO());
		const process_signal = new ReviewRunLockProcessSignalFixture(new Set(), new Set(), true, new Set());
		const lock_path = join(root, ".ai-code-guard", "review", ".review-run-lock");
		const recovery_path = `${lock_path}.recovery`;
		const crypto_adapter = new NodeCryptoAdapter();
		const recovery_lock = new ReviewRunLock({
			root: root,
			file_io: file_io,
			process_signal: process_signal,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: crypto_adapter,
			unique_token_adapter: crypto_adapter,
		});
		const acquired_by_recovery = recovery_lock.try_acquire();
		const canonical_lock_exists = file_io.file(lock_path).path_exists();
		const recovery_guard_released = !file_io.file(recovery_path).path_exists();
		const stale_entries = file_io
			.list_entries(join(root, ".ai-code-guard", "review"))
			.filter((entry) => entry.name.startsWith(".review-run-lock.stale."));
		recovery_lock.release();
		expect({
			acquired_by_recovery,
			canonical_lock_exists,
			recovery_guard_released,
			stale_paths_remaining: stale_entries.length,
		}).toEqual({
			acquired_by_recovery: true,
			canonical_lock_exists: true,
			recovery_guard_released: true,
			stale_paths_remaining: 0,
		});
	});

	test("removes the retired stale path", () => {
		const root = "/virtual/review-run-lock";
		const memory = new InMemoryFileIO();
		const file_io = new ReviewLockAcquisitionInterleavingScenario(root, memory);
		const process_signal = new ReviewRunLockProcessSignalFixture(new Set(), new Set(), true, new Set());
		const crypto_adapter = new NodeCryptoAdapter();
		const lock_options = {
			root,
			file_io,
			process_signal,
			path_adapter: new NodePathAdapter(),
			crypto_adapter,
			unique_token_adapter: crypto_adapter,
		};
		const scenario = new ReviewRunLockInterleavingsScenario(lock_options, file_io);
		const stale_path = scenario.seed_retired_stale_path();
		const lock = new ReviewRunLock(lock_options);
		lock.try_acquire();
		expect(file_io.file(stale_path).path_exists()).toBe(false);
	});
});
