import { resolve } from "node:path";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";

/** Responsibilities: _virtual project paths_, _project source ownership_. **/
export class DocumentationProjectFixture<Files extends { [Path in keyof Files]: string } = Record<never, never>> {
	public readonly _root: string;
	public _source_io!: ProjectSourceIOContract;
	private readonly _file_groups: readonly Files[];

	/** Responsibilities: _project source text collection_. **/
	private source_texts(file_groups: readonly Files[]): Map<string, string> {
		const source_files = new Map<string, string>();
		for (const files of file_groups) {
			for (const [path, text] of Object.entries(files)) {
				if (typeof text !== "string") {
					throw new TypeError("Fixture source text must be a string");
				}
				source_files.set(resolve(this._root, path), text);
			}
		}
		return source_files;
	}

	/** Responsibilities: _virtual documentation project construction_. **/
	public constructor(root = "/virtual/documentation-validation", ...file_groups: readonly Files[]) {
		this._root = resolve(root);
		this._file_groups = file_groups;
	}

	/** Responsibilities: _documentation source initialization_. **/
	public initialize_sources(path_adapter: NodePathAdapterProtocol): void {
		const source_files = this.source_texts(this._file_groups);
		this._source_io = new InMemoryProjectSourceIO(source_files, path_adapter);
	}

	/** Responsibilities: _fixture variants_. **/
	public create(
		name: string,
		files: ReadonlyMap<string, string>,
		path_adapter: NodePathAdapterProtocol,
	): DocumentationProjectFixture {
		const file_sources = Object.fromEntries(files);
		const fixture = new DocumentationProjectFixture(resolve(this._root, name), file_sources);
		fixture.initialize_sources(path_adapter);
		return fixture;
	}
}
