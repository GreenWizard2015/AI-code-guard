import type { ProjectSourceOverlayIOContract } from "src/source_protocols";

/** Responsibilities: _controlled source discovery failure_, _in-memory source access_. **/
export class TaskReviewFailingSourceIO implements ProjectSourceOverlayIOContract {
	private readonly _failure: Error;
	private _source_overrides: ReadonlyMap<string, string>;

	/** Responsibilities: _source failure initialization_. **/
	public constructor(failure: Error) {
		this._failure = failure;
		this._source_overrides = new Map();
	}

	/** Responsibilities: _source membership_. **/
	public source_available(_file: string): boolean {
		return false;
	}

	/** Responsibilities: _source discovery failure_. **/
	public source_paths(_root: string, _ignored_directories: ReadonlySet<string>): readonly string[] {
		throw this._failure;
	}

	/** Responsibilities: _source text access_. **/
	public source_text(_file: string): string {
		return this._source_overrides.get(_file) ?? "";
	}

	/** Responsibilities: _virtual source override acceptance_. **/
	public apply_source_overrides(overrides: ReadonlyMap<string, string>): void {
		this._source_overrides = overrides;
	}

	/** Responsibilities: _virtual source override cleanup_. **/
	public clear_source_overrides(): void {
		this._source_overrides = new Map();
	}
}
