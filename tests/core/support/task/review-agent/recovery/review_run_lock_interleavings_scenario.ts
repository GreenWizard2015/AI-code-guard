import { join } from "node:path";
import type { ReviewRunLock } from "src/core/support/task/review-agent/recovery/review_run_lock";
import type { ReviewRunLockOptions } from "src/core/support/task/review-agent/types";
import type { ReviewLockAcquisitionInterleavingScenario } from "tests/core/support/task/review-agent/review_lock_acquisition_interleaving_scenario";

/** Responsibilities: _lock recovery interleaving setup_, _retired stale path preparation_. **/
export class ReviewRunLockInterleavingsScenario {
	private readonly _options: ReviewRunLockOptions;
	private readonly _file_io: ReviewLockAcquisitionInterleavingScenario;
	private _recovery_guard_active: boolean;
	private _contender_acquired: boolean;
	private _stale_owner_unchanged: boolean;

	/** Responsibilities: _lock interleaving scenario initialization_. **/
	public constructor(options: ReviewRunLockOptions, file_io: ReviewLockAcquisitionInterleavingScenario) {
		this._options = options;
		this._file_io = file_io;
		this._recovery_guard_active = false;
		this._contender_acquired = true;
		this._stale_owner_unchanged = false;
	}

	/** Responsibilities: _blocked contender observation_. **/
	public observe_blocked_contender(contender: ReviewRunLock): void {
		const lock_path = join(this._options.root, ".ai-code-guard", "review", ".review-run-lock");
		const recovery_path = `${lock_path}.recovery`;
		const stale_owner_text = "999999999\nstale-owner\n";
		this._file_io.observe_recovery_claim(() => {
			this._recovery_guard_active = this._file_io.file(join(recovery_path, "owner")).path_exists();
			this._contender_acquired = contender.try_acquire();
			this._stale_owner_unchanged = this._file_io.file(join(lock_path, "owner")).file_text() === stale_owner_text;
		});
	}

	/** Responsibilities: _recovery guard observation_. **/
	public recovery_guard_active(): boolean {
		return this._recovery_guard_active;
	}

	/** Responsibilities: _contender acquisition observation_. **/
	public contender_acquired(): boolean {
		return this._contender_acquired;
	}

	/** Responsibilities: _stale owner observation_. **/
	public stale_owner_unchanged(): boolean {
		return this._stale_owner_unchanged;
	}

	/** Responsibilities: _retired stale path setup_. **/
	public seed_retired_stale_path(): string {
		const lock_path = join(this._options.root, ".ai-code-guard", "review", ".review-run-lock");
		const recovery_path = `${lock_path}.recovery`;
		const stale_path = `${lock_path}.stale.1234.recovery-token`;
		this._file_io.create_directory(recovery_path);
		this._file_io.file(join(recovery_path, "owner")).write_text("999999999\n");
		this._file_io.file(join(recovery_path, "stale-lock-path")).write_text(`${stale_path}\n`);
		this._file_io.create_directory(stale_path);
		this._file_io.file(join(stale_path, "owner")).write_text("999999998\nabandoned\n");
		return stale_path;
	}
}
