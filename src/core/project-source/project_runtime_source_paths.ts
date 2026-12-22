import { IGNORED_DIRS } from "src/constants";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";

/** Responsibilities: _runtime source discovery_, _duplicate path avoidance_. **/
export class ProjectRuntimeSourcePaths {
	private readonly _root: string;
	private readonly _runtime_source_extensions: ReadonlySet<string>;
	private readonly _source_io: ProjectSourceIOContract;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _runtime source inventory initialization_. **/
	public constructor(root: string, source_io: ProjectSourceIOContract, path_adapter: NodePathAdapterProtocol) {
		this._root = path_adapter.resolve(root);
		this._runtime_source_extensions = new Set([".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts", ".json"]);
		this._source_io = source_io;
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _runtime source extension filtering_. **/
	public source_paths(): string[] {
		const source_paths = this._source_io.source_paths(this._root, IGNORED_DIRS);
		const runtime_paths: string[] = [];
		for (const path of source_paths) {
			if (this._runtime_source_extensions.has(this._path_adapter.extname(path))) {
				runtime_paths.push(path);
			}
		}
		return runtime_paths;
	}

	/** Responsibilities: _runtime source path aggregation_, _duplicate path avoidance_. **/
	public append_to(paths: Set<string>, existing_paths: ReadonlySet<string>): void {
		for (const path of this.source_paths()) {
			if (existing_paths.has(path)) {
				continue;
			}
			paths.add(path);
		}
	}
}
