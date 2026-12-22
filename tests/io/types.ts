import type { SourceFileMapResolverCacheContract } from "src/core/project-source/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";

export type ReferenceProjectRootTestRequest = {
	project_root: string;
	entry_file: string;
	entry_text: string;
	source_texts: ReadonlyMap<string, string>;
	source_files: ReadonlyMap<string, string>;
};

export type ReferenceProjectRootTestDependencies = {
	source_file_map_cache: SourceFileMapResolverCacheContract;
	path_adapter: NodePathAdapterProtocol;
	ast_adapters: TypeScriptAstAdapterDependencies;
};
