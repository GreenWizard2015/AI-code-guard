import type {
	ImportedHelperFactoryLookupRequest,
	ImportedHelperLookupRequest,
	ImportedHelperProcessSource,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_usage_types";
import type {
	IntegrationImportBindings,
	ProcessAnalysisResultContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type ts from "typescript";

/** Responsibilities: _callable node match decisions_. **/
export type CallableNodeMatch = (candidate: ts.Node) => "match" | "skip" | "continue";

/** Responsibilities: _callable runtime call visitor_. **/
export type CallableRuntimeCallVisitor = (call: ts.CallExpression) => void;

/** Responsibilities: _module reference context_. **/
export type ModuleBindings = ReadonlyMap<string, string>;

/** Responsibilities: _module reference context_. **/
export type ModuleReferenceContext = { readonly bindings: ModuleBindings };

export type CallableImportedHelperFileImportLookup = () => boolean;
export type CallableImportedHelperBindingsLookup = () => IntegrationImportBindings;

/** Responsibilities: _imported helper factory lookup_. **/
export interface ImportedHelperFactoryAnalysisContract {
	helper_source_for(request: ImportedHelperLookupRequest): ProcessAnalysisResultContract<ImportedHelperProcessSource>;
	factory_returns_helper(
		request: ImportedHelperFactoryLookupRequest,
	): ProcessAnalysisResultContract<ImportedHelperProcessSource>;
}

/** Responsibilities: _module specifier extraction contract_. **/
export interface TypeScriptModuleSpecifierCollectorContract {
	specifier(syntax_node: ts.Node): string;
}
