import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ProjectSourceContentIOContract } from "src/source_protocols";
import type ts from "typescript";

/** Responsibilities: _configuration host construction_, _configuration source tracking_. **/
export class ProjectResolutionConfigHost {
	private readonly _source_io: ProjectSourceContentIOContract;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _configuration_sources: Set<string>;

	/** Responsibilities: _configuration source dependencies_. **/
	public constructor(
		source_io: ProjectSourceContentIOContract,
		path_adapter: NodePathAdapterProtocol,
		configuration_sources: Set<string>,
	) {
		this._source_io = source_io;
		this._path_adapter = path_adapter;
		this._configuration_sources = configuration_sources;
	}

	/** Responsibilities: _configuration source tracking_. **/
	public tracked_source(file: string): string {
		const resolved_file = this._path_adapter.resolve(file);
		this._configuration_sources.add(resolved_file);
		return resolved_file;
	}

	/** Responsibilities: _TypeScript configuration host representation_. **/
	public host(): ts.ParseConfigHost {
		return {
			useCaseSensitiveFileNames: true,
			readDirectory: (): string[] => [],
			fileExists: (file: string): boolean => {
				if (!this._source_io.source_available(file)) {
					return false;
				}
				return this.tracked_source(file).length > 0;
			},
			readFile: (file: string) => {
				if (!this._source_io.source_available(file)) {
					return undefined;
				}
				this.tracked_source(file);
				return this._source_io.source_text(file);
			},
		};
	}
}
