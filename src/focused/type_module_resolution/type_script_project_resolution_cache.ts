import { MODULE_CACHE_DISK_SCOPE, MODULE_CACHE_KEY_SEPARATOR, MODULE_CACHE_SNAPSHOT_SCOPE } from "src/constants";
import { TypeScriptProjectResolution } from "src/focused/type_module_resolution/type_script_project_resolution";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptProjectResolutionCacheContract } from "src/type_script_module_protocols";
import type { TypeScriptModuleResolutionContract } from "src/type_script_module_protocols";

/** Responsibilities: _project resolution caching_, _cache scope selection_. **/
export class TypeScriptProjectResolutionCache implements TypeScriptProjectResolutionCacheContract {
	private readonly _resolutions: Map<string, TypeScriptModuleResolutionContract>;
	private readonly _source_io: ProjectSourceIOContract;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _cache state initialization_. **/
	public constructor(
		source_io: ProjectSourceIOContract,
		path_adapter: NodePathAdapterProtocol,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._resolutions = new Map<string, TypeScriptModuleResolutionContract>();
		this._source_io = source_io;
		this._path_adapter = path_adapter;
		this._typescript = typescript;
	}

	/** Responsibilities: _cached project resolution_. **/
	public resolution(project_root: string, filesystem_fallback: boolean): TypeScriptModuleResolutionContract {
		let scope = MODULE_CACHE_SNAPSHOT_SCOPE;
		if (filesystem_fallback) {
			scope = MODULE_CACHE_DISK_SCOPE;
		}
		const cache_key = `${this._path_adapter.resolve(project_root)}${MODULE_CACHE_KEY_SEPARATOR}${scope}`;
		const cached = this._resolutions.get(cache_key);
		if (cached !== undefined) {
			return cached;
		}
		const project_resolution = new TypeScriptProjectResolution(
			project_root,
			this._source_io,
			this._path_adapter,
			this._typescript,
		);
		const resolution = project_resolution.resolution();
		this._resolutions.set(cache_key, resolution);
		return resolution;
	}
}
