import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { ProjectSourceScanContract } from "src/source_protocols";
import type {
	TypeScriptAstDeclarationAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";

export type TypeScriptProjectUnusedSymbolAstAdapters = {
	readonly declarations: TypeScriptAstDeclarationAdapterDependencies;
	readonly expressions: TypeScriptAstExpressionAdapterDependencies;
	readonly module_bindings: ModuleBindingAdapterProtocol;
	readonly type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
};

export type TypeScriptProjectSourceInventory = {
	readonly scanner: ProjectSourceScanContract;
	readonly scanned_files: readonly string[];
	readonly available_files: Set<string>;
	readonly relative_paths: ReadonlyMap<string, string>;
};
