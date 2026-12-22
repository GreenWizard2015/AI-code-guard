import { resolve } from "node:path";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";

/** Responsibilities: _file-read tracking_, _directory-entry policy_. **/
export class AstDiskCacheReadCountingFileIO extends InMemoryFileIO {
	private readonly _file_reads: Map<string, number>;
	private _directory_listing_empty: boolean;

	/** Responsibilities: _counter map initialization_. **/
	public constructor(empty_directory_listing = false) {
		super();
		this._file_reads = new Map<string, number>();
		this._directory_listing_empty = empty_directory_listing;
	}

	/** Responsibilities: _directory entry enumeration_. **/
	public override list_files(directory: string): readonly string[] {
		if (this._directory_listing_empty) {
			return [];
		}
		return super.list_files(directory);
	}

	/** Responsibilities: _read-count accounting_. **/
	public override file_text(file: string): string {
		const path = resolve(file);
		this._file_reads.set(path, (this._file_reads.get(path) ?? 0) + 1);
		return super.file_text(file);
	}

	/** Responsibilities: _read-count reset_. **/
	public reset_file_reads(): void {
		this._file_reads.clear();
	}

	/** Responsibilities: _file access counts_. **/
	public file_read_count(file: string): number {
		return this._file_reads.get(resolve(file)) ?? 0;
	}
}
