import { join } from "node:path";
import type { ReviewRunLockOptions } from "src/core/support/task/review-agent/types";
import type { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";

/** Responsibilities: _review agent recovery setup_, _production lock dependencies_. **/
export class ReviewRunLockAgentsScenario {
	private readonly _options: ReviewRunLockOptions;
	private readonly _file_io: InMemoryFileIO;

	/** Responsibilities: _lock production options_. **/
	private lock_options(): ReviewRunLockOptions {
		return this._options;
	}

	/** Responsibilities: _agent recovery scenario initialization_. **/
	public constructor(options: ReviewRunLockOptions, file_io: InMemoryFileIO) {
		this._options = options;
		this._file_io = file_io;
	}

	/** Responsibilities: _orphaned group ownership setup_. **/
	public seed_orphaned_group_with_survivor(): ReviewRunLockOptions {
		const lock_path = join(this._options.root, ".ai-code-guard", "review", ".review-run-lock");
		const agents_path = join(lock_path, "agents");
		this._file_io.create_directory(agents_path);
		this._file_io.file(join(lock_path, "owner")).write_text("999999999\nstale-owner\n");
		this._file_io.file(join(agents_path, "4321")).write_text("4321\nold-start\nold-boot\nreview-run-token\n");
		return this.lock_options();
	}

	/** Responsibilities: _unresponsive agent identity setup_. **/
	public seed_agent_with_failed_termination(): ReviewRunLockOptions {
		const lock_path = join(this._options.root, ".ai-code-guard", "review", ".review-run-lock");
		const stat_fields = Array.from({ length: 19 }, () => "0");
		stat_fields.push("agent-start");
		this._file_io.seed_files(
			new Map([
				["/proc/4321/stat", `4321 (agent) ${stat_fields.join(" ")}\n`],
				["/proc/sys/kernel/random/boot_id", "current-boot\n"],
			]),
		);
		this._file_io.create_directory(lock_path);
		this._file_io.file(join(lock_path, "owner")).write_text("999999999\nstale-owner\n");
		this._file_io.create_directory(join(lock_path, "agents"));
		this._file_io.file(join(lock_path, "agents", "4321")).write_text("4321\nagent-start\ncurrent-boot\n");
		return this.lock_options();
	}
}
