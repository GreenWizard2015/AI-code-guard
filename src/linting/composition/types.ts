import type { ReadonlyStringSetMap } from "src/analysis_types";
import type { SourceFileResolverContract } from "src/core/project-source/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { PythonProjectImportContext } from "src/source_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import type ts from "typescript";

/** Responsibilities: _composition model configuration_. **/
export type CompositionModelOptions = {
	readonly project_root: string;
	readonly import_context: PythonProjectImportContext;
	readonly source_resolver: SourceFileResolverContract;
	readonly filesystem_fallback: boolean;
	readonly source_io: ProjectSourceIOContract;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _TypeScript composition model configuration_. **/
export type TypeScriptCompositionModelOptions = {
	readonly file: string;
	readonly source_file: ts.SourceFile;
	readonly export_resolver: TypeScriptModuleExportsContract;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _constructor assignment traversal scope_. **/
export type ConstructorAssignmentScope = {
	readonly fields: ReadonlyStringSetMap;
	readonly construction_bindings: Map<string, readonly string[]>;
};
