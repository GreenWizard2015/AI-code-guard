import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ProjectPathRelationContract } from "src/project_protocols";

/** Responsibilities: _rooted path classification_, _directory segment lookup_. **/
export class ProjectPathRelation implements ProjectPathRelationContract {
	private readonly _relative_path: string;
	private readonly _inside: boolean;

	/** Responsibilities: _rooted path classification_. **/
	public constructor(root: string, candidate: string, path_adapter: NodePathAdapterProtocol) {
		const relative_path = path_adapter.relative(root, candidate);
		const parent_path = "../";
		this._relative_path = relative_path;
		let inside = true;
		if (path_adapter.absolute(relative_path)) {
			inside = false;
		}
		if (relative_path === "..") {
			inside = false;
		}
		if (relative_path.startsWith(parent_path) || relative_path.startsWith("..\\")) {
			inside = false;
		}
		this._inside = inside;
	}

	/** Responsibilities: _strict descendant classification_. **/
	public strictly_nested(): boolean {
		if (!this._inside) {
			return false;
		}
		return this._relative_path.length > 0;
	}

	/** Responsibilities: _relative path access_. **/
	public path(): string {
		return this._relative_path;
	}

	/** Responsibilities: _path containment access_. **/
	public inside_root(): boolean {
		return this._inside;
	}

	/** Responsibilities: _ignored directory matching_. **/
	public contains_any_directory(names: ReadonlySet<string>): boolean {
		for (const segment of this._relative_path.split(/[\\/]/)) {
			if (names.has(segment)) {
				return true;
			}
		}
		return false;
	}
}
