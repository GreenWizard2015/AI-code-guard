import type ts from "typescript";

/** Responsibilities: _module name resolution status_. **/
export type TypeScriptModuleNameResolutionKind = "resolved" | "unresolved";

/** Responsibilities: _module name resolution state_. **/
export type TypeScriptModuleNameResolution = {
	readonly kind: TypeScriptModuleNameResolutionKind;
	readonly module_name: string;
};

/** Responsibilities: _module API import bindings_. **/
export type ModuleApiImportsState = {
	namespaces: Set<string>;
	functions: Set<string>;
	direct_imports: Map<string, string>;
	module_names: Map<string, string>;
};

/** Responsibilities: _ambient API binding contract_. **/
export interface TypeScriptAmbientApiBindingsAdapterProtocol {
	bindings(source_file: ts.SourceFile): ReadonlyMap<string, string>;
	append_to(source_file: ts.SourceFile, state: ModuleApiImportsState): void;
}
