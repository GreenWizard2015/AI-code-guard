import { IGNORED_DIRECTORIES, PROJECT_PREFIXES, SOURCE_EXTENSIONS } from "src/constants";
import type { ProjectContextState } from "src/model_types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";

/** Responsibilities: _project source discovery_, _context source selection_. **/
export class ProjectSourceFileDiscovery {
	private readonly _root: string;
	private readonly _context_state: ProjectContextState;
	private readonly _source_io: ProjectSourceIOContract;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _supported project source classification_. **/
	private project_source_file(name: string, path: string): boolean {
		if (!SOURCE_EXTENSIONS.has(this._path_adapter.extname(name))) {
			return false;
		}
		return PROJECT_PREFIXES.some((prefix) => path.startsWith(prefix));
	}

	/** Responsibilities: _source discovery initialization_. **/
	public constructor(root: string, context_state: ProjectContextState, path_adapter: NodePathAdapterProtocol) {
		this._root = root;
		this._context_state = context_state;
		this._source_io = context_state.value.source_io();
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _context source file selection_. **/
	public context_source_files(): string[] {
		const files: string[] = [];
		for (const source of this._context_state.value.files()) {
			if (SOURCE_EXTENSIONS.has(this._path_adapter.extname(source.absolute_path))) {
				files.push(source.absolute_path);
			}
		}
		return files;
	}

	/** Responsibilities: _project source tree traversal_. **/
	public filesystem_source_files(): string[] {
		const files: string[] = [];
		for (const file of this._source_io.source_paths(this._root, IGNORED_DIRECTORIES)) {
			const path = this._path_adapter.relative(this._root, file).split("\\").join("/");
			if (this.project_source_file(this._path_adapter.basename(file), path)) {
				files.push(file);
			}
		}
		return files;
	}
}
