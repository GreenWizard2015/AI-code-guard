import type { SourceFileResolverContract } from "src/core/project-source/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptModuleCache,
	TypeScriptModuleExportsContract,
	TypeScriptModulePathCatalogContract,
} from "src/type_script_module_protocols";
import type { TypeScriptDeclarationIndexContract } from "src/typescript_runtime_protocols";

/** Responsibilities: _module export scope initialization_. **/
export type TypeScriptModuleExportScopeOptions = {
	readonly project_root: string;
	readonly module_paths: TypeScriptModulePathCatalogContract;
	readonly module_resolver: TypeScriptModuleExportsContract;
	readonly module_cache: TypeScriptModuleCache;
	readonly declaration_index: TypeScriptDeclarationIndexContract;
	readonly typescript: TypeScriptModuleAdapterDependencies;
};

/** Responsibilities: _module exports context initialization_. **/
export type TypeScriptModuleExportsContextOptions = {
	readonly project_root: string;
	readonly source_files: SourceFileResolverContract;
	readonly filesystem_fallback: boolean;
	readonly source_io: ProjectSourceIOContract;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly typescript: TypeScriptModuleAdapterDependencies;
};
