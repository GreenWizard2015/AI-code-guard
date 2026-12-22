import type { FileEntry } from "src/io/protocols";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";

/** Responsibilities: _directory access policy_, _virtual file access_. **/
export class UnreadableDirectoryFileIO extends InMemoryFileIO {
	private _unreadable_directory: string;

	/** Responsibilities: _failure state initialization_. **/
	public constructor() {
		super();
		this._unreadable_directory = "";
	}

	/** Responsibilities: _unreadable directory selection_. **/
	public deny_directory_reads(directory: string): void {
		this._unreadable_directory = directory;
	}

	/** Responsibilities: _virtual directory entry access_. **/
	public override list_entries(directory: string): readonly FileEntry[] {
		if (directory === this._unreadable_directory) {
			throw new Error("EACCES: simulated unreadable source directory");
		}
		return super.list_entries(directory);
	}
}
