import type { SourceFileMapResolverCacheContract } from "src/core/project-source/types";
import { TypeScriptModuleExportsContext } from "src/focused/module-resolution/exports/type_script_module_exports_context";
import type { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import ts from "typescript";

/** Responsibilities: _project configuration identity_, _module resolution fixtures_. **/
export class ProjectConfigurationIdentityFixtures {
	private readonly _source_file_map_cache: SourceFileMapResolverCacheContract;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _compiler configuration host_. **/
	private config_host(source_io: InMemoryProjectSourceIO): ts.ParseConfigHost {
		return {
			useCaseSensitiveFileNames: true,
			readDirectory: () => [],
			fileExists: (file) => source_io.source_available(file),
			readFile: (file) => source_io.source_text(file),
		};
	}

	/** Responsibilities: _compiler module host_. **/
	private module_host(source_io: InMemoryProjectSourceIO): ts.ModuleResolutionHost {
		return {
			fileExists: (file) => source_io.source_available(file),
			readFile: (file) => source_io.source_text(file),
		};
	}

	/** Responsibilities: _project fixture initialization_. **/
	public constructor(source_file_map_cache: SourceFileMapResolverCacheContract, path_adapter: NodePathAdapterProtocol) {
		this._source_file_map_cache = source_file_map_cache;
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _source AST construction_. **/
	public source_files(source_io: InMemoryProjectSourceIO, paths: readonly string[]): Map<string, ts.SourceFile> {
		return new Map(
			paths.map((file) => [file, ts.createSourceFile(file, source_io.source_text(file), ts.ScriptTarget.Latest, true)]),
		);
	}

	/** Responsibilities: _compiler module target resolution_. **/
	public compiler_target(
		root: string,
		source_io: InMemoryProjectSourceIO,
		config_file: string,
		consumer_file: string,
		specifier: string,
	): string {
		const config = ts.readConfigFile(config_file, (file) => source_io.source_text(file));
		const options = ts.parseJsonConfigFileContent(
			config.config,
			this.config_host(source_io),
			root,
			undefined,
			config_file,
		).options;
		const resolved = ts.resolveModuleName(
			specifier,
			consumer_file,
			options,
			this.module_host(source_io),
		).resolvedModule;
		if (resolved === undefined) {
			return "";
		}
		return resolved.resolvedFileName;
	}

	/** Responsibilities: _module exports fixture construction_. **/
	public module_exports_context(
		root: string,
		source_io: InMemoryProjectSourceIO,
		paths: readonly string[],
	): TypeScriptModuleExportsContext {
		const source_files = this.source_files(source_io, paths);
		const ast_adapters = new TypeScriptAstAdapters();
		const dependencies = ast_adapters.dependencies();
		return new TypeScriptModuleExportsContext({
			project_root: root,
			source_files: this._source_file_map_cache.for_map(source_files),
			filesystem_fallback: false,
			source_io,
			path_adapter: this._path_adapter,
			typescript: dependencies.typescript,
		});
	}
}
