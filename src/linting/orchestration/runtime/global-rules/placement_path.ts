import { PYTHON_PACKAGE_MARKER } from "src/constants";
import { ProjectPathRelation } from "src/core/project-source/project_path_relation";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";

/** Responsibilities: _package path resolution_, _import boundary calculation_. **/
export class PlacementPath {
	private readonly _root: string;
	private readonly _files: ReadonlySet<string>;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _next Python package ancestor_. **/
	private parent_package_directory(directory: string): string {
		if (directory === this._root) {
			return "";
		}
		const parent_directory = this._path_adapter.dirname(directory);
		if (parent_directory === directory) {
			return "";
		}
		return parent_directory;
	}

	/** Responsibilities: _Python package ancestor search_. **/
	private package_root_from(directory: string): string {
		let current_directory = directory;
		while (true) {
			const relation = new ProjectPathRelation(this._root, current_directory, this._path_adapter);
			if (!relation.inside_root()) {
				return "";
			}
			if (this._files.has(this._path_adapter.join(current_directory, PYTHON_PACKAGE_MARKER))) {
				return current_directory;
			}
			const parent_directory = this.parent_package_directory(current_directory);
			if (parent_directory.length === 0) {
				return "";
			}
			current_directory = parent_directory;
		}
	}

	/** Responsibilities: _placement path dependencies_. **/
	public constructor(root: string, files: ReadonlySet<string>, path_adapter: NodePathAdapterProtocol) {
		this._root = root;
		this._files = files;
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _Python package boundary_. **/
	public python_package_root(file: string): string {
		if (!file.endsWith(".py")) {
			return "";
		}
		return this.package_root_from(this._path_adapter.dirname(file));
	}

	/** Responsibilities: _boundary-relative path parts_. **/
	public boundary_path_parts(boundary: string, file: string): string[] {
		if (boundary.length > 0 && file.startsWith(`${boundary}/`)) {
			return this._path_adapter.relative(boundary, this._path_adapter.dirname(file)).split(/[\\/]/u).filter(Boolean);
		}
		const directory = this._path_adapter.dirname(file);
		const relative_directory = this._path_adapter.relative(this._root, directory).replaceAll("\\", "/");
		if (relative_directory.length === 0) {
			return [];
		}
		return relative_directory.split("/").filter(Boolean);
	}

	/** Responsibilities: _shared path parts_. **/
	public common_parts(paths: string[][]): string[] {
		const first_path = paths.at(0);
		if (first_path === undefined) {
			return [];
		}
		const result: string[] = [];
		for (let index = 0; index < first_path.length; index += 1) {
			const part = first_path[index];
			if (part === undefined || paths.some((path) => path[index] !== part)) {
				break;
			}
			result.push(part);
		}
		return result;
	}

	/** Responsibilities: _focused folder distinction_. **/
	public focused_folder_distinct(target_parts: string[], common: string[], importer_parts: string[][]): boolean {
		const focused_folder = target_parts[common.length];
		if (focused_folder === undefined) {
			return false;
		}
		return importer_parts.every((parts) => !parts.slice(common.length).includes(focused_folder));
	}
}
