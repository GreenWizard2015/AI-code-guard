import { SHARED_MODULE_CACHES } from "src/constants";
import type { SourceFileResolverContract } from "src/core/project-source/types";
import { TypeScriptModuleExports } from "src/focused/module-resolution/exports/type_script_module_exports";
import type { TypeScriptModuleExportsContextOptions } from "src/focused/module-resolution/types";
import { TypeScriptModulePathCatalog } from "src/focused/type_module_resolution/type_script_module_path_catalog";
import { TypeScriptProjectResolutionCache } from "src/focused/type_module_resolution/type_script_project_resolution_cache";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptModuleExportsContract,
	TypeScriptProjectResolutionCacheContract,
} from "src/type_script_module_protocols";
import type { TypeScriptModulePathCatalogContract } from "src/type_script_module_protocols";
import type { TypeScriptModuleCache } from "src/type_script_module_protocols";

/** Responsibilities: _module resolution context_, _module export resolver assembly_. **/
export class TypeScriptModuleExportsContext {
	private readonly _project_root: string;
	private readonly _source_files: SourceFileResolverContract;
	private readonly _filesystem_fallback: boolean;
	private readonly _source_io: ProjectSourceIOContract;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _shared cache lookup_. **/
	private module_cache(): TypeScriptModuleCache {
		const source_files = this._source_files;
		let source_caches = SHARED_MODULE_CACHES.get(source_files);
		if (source_caches === undefined) {
			source_caches = new WeakMap<ProjectSourceIOContract, TypeScriptModuleCache>();
			SHARED_MODULE_CACHES.set(source_files, source_caches);
		}
		let cache = source_caches.get(this._source_io);
		if (cache === undefined) {
			cache = this.create_module_cache();
			source_caches.set(this._source_io, cache);
		}
		return cache;
	}

	/** Responsibilities: _module cache initialization_. **/
	private create_module_cache(): TypeScriptModuleCache {
		return {
			module_symbols: new Map(),
			resolved_exports: new Map(),
			resolutions: new WeakMap(),
			declaration_indexes: new WeakMap(),
			default_declarations: new WeakMap(),
			export_assignments: new WeakMap(),
			exported_declarations: new WeakMap(),
			named_export_indexes: new WeakMap(),
			local_import_indexes: new WeakMap(),
			symbol_kinds: new WeakMap(),
		};
	}

	/** Responsibilities: _project resolution cache lookup_. **/
	private project_resolution(module_cache: TypeScriptModuleCache): TypeScriptProjectResolutionCacheContract {
		let resolution = module_cache.resolutions.get(this._source_io);
		if (resolution === undefined) {
			resolution = new TypeScriptProjectResolutionCache(this._source_io, this._path_adapter, this._typescript);
			module_cache.resolutions.set(this._source_io, resolution);
		}
		return resolution;
	}

	/** Responsibilities: _module resolution context storage_. **/
	public constructor(options: TypeScriptModuleExportsContextOptions) {
		this._project_root = options.project_root;
		this._source_files = options.source_files;
		this._filesystem_fallback = options.filesystem_fallback;
		this._source_io = options.source_io;
		this._path_adapter = options.path_adapter;
		this._typescript = options.typescript;
	}
	/** Responsibilities: _module path catalog creation_. **/
	public module_paths(): TypeScriptModulePathCatalogContract {
		const module_cache = this.module_cache();
		const root = this._path_adapter.resolve(this._project_root);
		const resolution = this.project_resolution(module_cache).resolution(root, this._filesystem_fallback);
		return new TypeScriptModulePathCatalog({
			project_root: root,
			shared_source_files: this._source_files,
			filesystem_fallback: this._filesystem_fallback,
			resolution,
			source_io: this._source_io,
			path_adapter: this._path_adapter,
			source_files: this._typescript.source_files,
		});
	}

	/** Responsibilities: _module exports resolver access_. **/
	public module_exports(): TypeScriptModuleExportsContract {
		const module_cache = this.module_cache();
		return new TypeScriptModuleExports({
			project_root: this._path_adapter.resolve(this._project_root),
			module_paths: this.module_paths(),
			module_cache,
			typescript: this._typescript,
		});
	}
}
