import { PythonImportRootIndex } from "src/core/project-source/python-imports/python_import_root_index";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { PythonDirectoryFilesCache, PythonDirectoryMap, PythonImportRootCache } from "src/python_types";
import type { PythonImportRootIndexContract } from "src/python_types";
import type { PythonImportFileIndexContract } from "src/source_protocols";

/** Responsibilities: _directory descendant file index_, _Python import root index_, _source snapshot cache_. **/
export class PythonImportFileIndex implements PythonImportFileIndexContract {
	private readonly _directory_files_cache: PythonDirectoryFilesCache;
	private readonly _root_indexes: PythonImportRootCache;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _directory descendant file registration_. **/
	private append_directory_file(file: string, directories: PythonDirectoryMap): void {
			let current = this._path_adapter.dirname(file);
		while (current.length > 0) {
			let directory_files = directories.get(current);
			if (directory_files === undefined) {
				directory_files = [];
			}
			directory_files.push(file);
			directories.set(current, directory_files);
			const parent = this._path_adapter.dirname(current);
			if (parent === current) {
				break;
			}
			current = parent;
		}
	}

	/** Responsibilities: _Python import index dependencies_. **/
	public constructor(path_adapter: NodePathAdapterProtocol) {
		this._directory_files_cache = new WeakMap();
		this._root_indexes = new WeakMap();
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _directory descendant file index_. **/
	public directories(files: ReadonlySet<string>): PythonDirectoryMap {
		let directories = this._directory_files_cache.get(files);
		if (directories === undefined) {
			directories = new Map();
			for (const file of files) {
				this.append_directory_file(file, directories);
			}
			this._directory_files_cache.set(files, directories);
		}
		return directories;
	}

	/** Responsibilities: _Python import root view_. **/
	public for_root(root: string, files: ReadonlySet<string>): PythonImportRootIndexContract {
		let indexes = this._root_indexes.get(files);
		if (indexes === undefined) {
			indexes = new Map();
			this._root_indexes.set(files, indexes);
		}
		let index = indexes.get(root);
		if (index === undefined) {
			index = new PythonImportRootIndex(root, files, this.directories(files), this._path_adapter);
			indexes.set(root, index);
		}
		return index;
	}

	/** Responsibilities: _Python relative import resolution_. **/
	public relative_module_path(importer: string, specifier: string): string {
		let level = 0;
		while (specifier[level] === ".") {
			level += 1;
		}
		let base = this._path_adapter.dirname(importer);
		for (let index = 1; index < level; index += 1) {
			base = this._path_adapter.dirname(base);
		}
		const module = specifier.slice(level);
		if (module.length === 0) {
			return base;
		}
		const module_parts = module.split(".");
		return this._path_adapter.join(base, ...module_parts);
	}
}
