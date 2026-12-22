import { NodeFileIO } from "src/io/node_file_io";
import type { ProjectSourceOverlayIOContract } from "src/source_protocols";

/** Responsibilities: _source text access_, _source line endings normalization_. **/
export class SourceText implements ProjectSourceOverlayIOContract {
	private readonly _file_io: NodeFileIO;
	private readonly _source_overrides: Map<string, string>;


	/** Responsibilities: _recursive source path collection_. **/
	private append_paths(directory: string, paths: string[], ignored_directories: ReadonlySet<string>): void {
		for (const entry of this._file_io.list_entries(directory)) {
			const path = this._file_io.child_path(directory, entry.name);
			if (entry.is_directory) {
				if (!ignored_directories.has(entry.name)) {
					this.append_paths(path, paths, ignored_directories);
				}
				continue;
			}
			if (entry.is_file) {
				paths.push(path);
			}
		}
	}

	/** Responsibilities: _project source adapter setup_. **/
	public constructor() {
		this._file_io = new NodeFileIO(process.cwd());
		this._source_overrides = new Map<string, string>();
	}

	/** Responsibilities: _source path inventory_. **/
	public source_paths(root: string, ignored_directories: ReadonlySet<string>): readonly string[] {
		const paths: string[] = [];
		this.append_paths(root, paths, ignored_directories);
		return paths;
	}

	/** Responsibilities: _output normalization source text_. **/
	public source_text(file: string): string {
		const normalized_file = file.trim();
		if (!normalized_file) {
			throw new Error("Source file path is required.");
		}
		const source_override = this._source_overrides.get(this._file_io.file(normalized_file).path());
		let source = "";
		if (source_override !== undefined) {
			source = source_override;
		} else {
			source = this._file_io.file(normalized_file).file_text();
		}
		if (!source.includes("\r")) {
			return source;
		}
		return source.replace(/\r\n?/g, "\n");
	}

	/** Responsibilities: _source file availability_. **/
	public source_available(file: string): boolean {
		const normalized_file = file.trim();
		if (!normalized_file) {
			return false;
		}
		return this._file_io.path_is_file(normalized_file);
	}
	/** Responsibilities: _source override configuration_. **/
	public apply_source_overrides(overrides: ReadonlyMap<string, string>): void {
		this._source_overrides.clear();
		for (const [path, text] of overrides) {
			this._source_overrides.set(this._file_io.file(path).path(), text);
		}
	}

	/** Responsibilities: _source override cleanup_. **/
	public clear_source_overrides(): void {
		this._source_overrides.clear();
	}
}
