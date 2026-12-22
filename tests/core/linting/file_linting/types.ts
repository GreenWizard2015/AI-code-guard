import type { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import type { TypeScriptScannerOptions } from "src/model_types";
import type { TypeScriptModuleResolverContract } from "src/type_script_module_protocols";

export type ModuleNamespaceDependencyFixtureValue = {
	readonly ast_file: TypeScriptAstFile;
	readonly options: TypeScriptScannerOptions;
	readonly calls: { readonly module_paths: string[]; readonly resolved_bindings: string[] };
	readonly initial_names: ReadonlySet<string>;
};

export type ModuleResolverFixture = {
	readonly resolver: TypeScriptModuleResolverContract;
	readonly calls: { readonly module_paths: string[]; readonly resolved_bindings: string[] };
};
