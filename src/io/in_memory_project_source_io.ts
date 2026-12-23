import { ProjectPathRelation } from "src/core/project-source/project_path_relation";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ProjectPathRelationContract } from "src/project_protocols";
import type { ProjectSourceOverlayIOContract } from "src/source_protocols";

/** Responsibilities: _source snapshot membership_, _source text retrieval_. **/
export class InMemoryProjectSourceIO implements ProjectSourceOverlayIOContract {
	private readonly _source_texts: ReadonlyMap<string, string>;
	private readonly _source_overrides: Map<string, string>;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _source path inclusion policy_. **/
	private source_is_included(relation: ProjectPathRelationContract, ignored_directories: ReadonlySet<string>): boolean {
		if (!relation.inside_root()) {
			return false;
		}
		return !relation.contains_any_directory(ignored_directories);
	}

	/** Responsibilities: _source snapshot ownership_. **/
	public constructor(source_texts: ReadonlyMap<string, string>, path_adapter: NodePathAdapterProtocol) {
		this._source_texts = source_texts;
		this._source_overrides = new Map<string, string>();
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _source snapshot membership_. **/
	public source_available(file: string): boolean {
		return this._source_texts.has(this._path_adapter.resolve(file));
	}

	/** Responsibilities: _source path inventory_. **/
	public source_paths(root: string, ignored_directories: ReadonlySet<string>): readonly string[] {
		const paths: string[] = [];
		let absolute_root = "";
		if (root.length > 0) {
			absolute_root = this._path_adapter.resolve(root);
		}
		for (const path of this._source_texts.keys()) {
			if (root.length > 0) {
				const relation = new ProjectPathRelation(absolute_root, path, this._path_adapter);
				if (!this.source_is_included(relation, ignored_directories)) {
					continue;
				}
			}
			paths.push(path);
		}
		return paths;
	}

	/** Responsibilities: _source text retrieval_. **/
	public source_text(file: string): string {
		const override = this._source_overrides.get(this._path_adapter.resolve(file));
		if (override !== undefined) {
			return override;
		}
		const text = this._source_texts.get(this._path_adapter.resolve(file));
		if (text === undefined) {
			return "";
		}
		return text;
	}

	/** Responsibilities: _virtual source override setup_. **/
	public apply_source_overrides(overrides: ReadonlyMap<string, string>): void {
		this._source_overrides.clear();
		for (const [path, text] of overrides) {
			this._source_overrides.set(this._path_adapter.resolve(path), text);
		}
	}

	/** Responsibilities: _virtual source override cleanup_. **/
	public clear_source_overrides(): void {
		this._source_overrides.clear();
	}
}
