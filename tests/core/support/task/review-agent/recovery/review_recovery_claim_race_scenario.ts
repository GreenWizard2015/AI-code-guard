import type { ReviewRecoveryClaimOptions } from "src/core/support/task/review-agent/types";

/** Responsibilities: _stale claim race setup_, _production claim dependencies_. **/
export class ReviewRecoveryClaimRaceScenario {
	private readonly _options: ReviewRecoveryClaimOptions;

	/** Responsibilities: _claim race scenario initialization_. **/
	public constructor(options: ReviewRecoveryClaimOptions) {
		this._options = options;
		this._options.file_io.create_directory(this._options.path);
		this._options.file_io.file(`${this._options.path}/owner`).write_text("999999999\nstale-owner\n");
	}

	/** Responsibilities: _replacement claim options_. **/
	public claim_options(): ReviewRecoveryClaimOptions {
		return {
			path: this._options.path,
			file_io: this._options.file_io,
			process_signal: this._options.process_signal,
			failure_classification: this._options.failure_classification,
			path_adapter: this._options.path_adapter,
			crypto_adapter: this._options.crypto_adapter,
			unique_token_adapter: this._options.unique_token_adapter,
		};
	}
}
