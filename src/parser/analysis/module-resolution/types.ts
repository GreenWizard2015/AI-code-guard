import type { SourceFileResolverContract } from "src/core/project-source/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptCreateRequireLoaderAliasIndexContract } from "src/parser/analysis/module-resolution/protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { LoaderBindings } from "src/worker_types";
import type ts from "typescript";

export type ModuleExportsOptions = {
	readonly project_root: string;
	readonly source_files: SourceFileResolverContract;
	readonly filesystem_fallback: boolean;
	readonly source_io: ProjectSourceIOContract;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

export type LoaderNameQuery = { readonly source_file: ts.SourceFile; readonly bindings: LoaderBindings };
export type LoaderCallQuery = {
	readonly call: ts.CallExpression;
	readonly bindings: LoaderBindings;
	readonly names: ReadonlySet<string>;
};
export type LoaderNodeQuery = {
	readonly syntax_node: ts.Node;
	readonly bindings: LoaderBindings;
	readonly names: ReadonlySet<string>;
};
export type LoaderNameTraversal = {
	readonly syntax_node: ts.Node;
	readonly bindings: LoaderBindings;
	readonly names: Set<string>;
};
export type ImportTraversal = {
	readonly syntax_node: ts.Node;
	readonly imports: string[];
	readonly bindings: LoaderBindings;
	readonly names: ReadonlySet<string>;
};

export type LoaderNameSet = ReadonlySet<string>;

export type LoaderNamesBySource = WeakMap<ts.SourceFile, LoaderNameSet>;

/** Responsibilities: _createRequire loader alias index construction_. **/
export type TypeScriptCreateRequireLoaderAliasIndexOptions = {
	readonly source_file: ts.SourceFile;
	readonly bindings: LoaderBindings;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _createRequire import collector construction_. **/
export type TypeScriptCreateRequireImportCollectorOptions = {
	readonly source_file: ts.SourceFile;
	readonly bindings: LoaderBindings;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
	readonly loader_alias_index: TypeScriptCreateRequireLoaderAliasIndexContract;
};
