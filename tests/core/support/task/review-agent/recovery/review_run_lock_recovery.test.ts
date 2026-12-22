import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodePathAdapter } from "src/node_path_adapter";
import { ReviewRunLock } from "src/core/support/task/review-agent/recovery/review_run_lock";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { ReviewRunLockProcessSignalFixture } from "tests/bridge/ts/core/support/task/review-agent/review_run_lock_process_signal_fixture";
import { ReviewLockAcquisitionInterleavingScenario } from "tests/core/support/task/review-agent/review_lock_acquisition_interleaving_scenario";
import { ReviewRunLockInterleavingsScenario } from "tests/core/support/task/review-agent/recovery/review_run_lock_interleavings_scenario";

describe("review run lock recovery", () => {
	test("recovers a lock directory left without an owner", () => {
		const root = "/virtual/review-run-lock";
		const file_io = new InMemoryFileIO();
		const process_signal = new ReviewRunLockProcessSignalFixture(new Set(), new Set(), true, new Set());
		const lock_path = join(root, ".ai-code-guard", "review", ".review-run-lock");
		file_io.create_directory(lock_path);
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
		lock.release();
		const lock_remains = file_io.file(lock_path).path_exists();
		expect(lock_remains).toBe(false);
	});

	test("does not release another owner's replacement lock", () => {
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
		file_io.file(join(lock_path, "owner")).write_text("999999999\nother-owner\n");
		lock.release();
		const replacement_remains = file_io.file(lock_path).path_exists();
		expect(replacement_remains).toBe(true);
	});

	test("does not publish while another owner recovers a stale lock", () => {
		const root = "/virtual/review-run-lock";
		const lock_path = join(root, ".ai-code-guard", "review", ".review-run-lock");
		const recovery_path = `${lock_path}.recovery`;
		const file_io = new InMemoryFileIO();
		file_io.create_directory(recovery_path);
		file_io.file(join(recovery_path, "owner")).write_text(`${process.pid}\n`);
		const recovering_owner_signal = new ReviewRunLockProcessSignalFixture(
			new Set([process.pid]),
			new Set(),
			true,
			new Set(),
		);
		const crypto_adapter = new NodeCryptoAdapter();
		const lock = new ReviewRunLock({
			root: root,
			file_io: file_io,
			process_signal: recovering_owner_signal,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: crypto_adapter,
			unique_token_adapter: crypto_adapter,
		});
		const acquired = lock.try_acquire();
		const canonical_lock_exists = file_io.file(lock_path).path_exists();
		expect({ acquired, canonical_lock_exists }).toEqual({ acquired: false, canonical_lock_exists: false });
	});

	test("reclaims a stale owner and publishes a new lock", () => {
		const root = "/virtual/review-run-lock";
		const file_io = new InMemoryFileIO();
		const process_signal = new ReviewRunLockProcessSignalFixture(new Set(), new Set(), true, new Set());
		const lock_path = join(root, ".ai-code-guard", "review", ".review-run-lock");
		file_io.create_directory(lock_path);
		file_io.file(join(lock_path, "owner")).write_text("999999999\nstale-owner\n");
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
		lock.release();
		const lock_remains = file_io.file(lock_path).path_exists();
		expect(lock_remains).toBe(false);
	});

	test("blocks a contender while the recovery claim is active", () => {
		const root = "/virtual/review-run-lock";
		const file_io = new ReviewLockAcquisitionInterleavingScenario(root, new InMemoryFileIO());
		const process_signal = new ReviewRunLockProcessSignalFixture(new Set([process.pid]), new Set(), true, new Set());
		const recovery_crypto = new NodeCryptoAdapter();
		const lock_options = {
			root,
			file_io,
			process_signal,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: recovery_crypto,
			unique_token_adapter: recovery_crypto,
		};
		const recovery_lock = new ReviewRunLock(lock_options);
		const contender_lock = new ReviewRunLock(lock_options);
		const scenario = new ReviewRunLockInterleavingsScenario(lock_options, file_io);
		scenario.observe_blocked_contender(contender_lock);
		recovery_lock.try_acquire();
		recovery_lock.release();
		expect({
			recovery_guard_active: scenario.recovery_guard_active(),
			contender_acquired: scenario.contender_acquired(),
		}).toEqual({
			recovery_guard_active: true,
			contender_acquired: false,
		});
	});
});
