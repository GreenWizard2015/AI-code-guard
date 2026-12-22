import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptProxyExpressionsContract } from "src/typescript_analysis_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _runtime alias analysis_. **/
export interface RuntimeBuiltinAliasAnalysisContract {
	target(node: ts.Node, left_chain: readonly string[]): boolean;
}

/** Responsibilities: _runtime builtin predicate collaborators_. **/
export type RuntimeBuiltinPredicatesOptions = {
	readonly declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	readonly static_expression_values: StaticExpressionValuesContract;
	readonly proxy_expressions: TypeScriptProxyExpressionsContract;
	readonly alias_analysis: RuntimeBuiltinAliasAnalysisContract;
	readonly expression_names: ExpressionNamesContract;
	readonly expression_adapters: TypeScriptAstExpressionAdapterDependencies;
};

/** Responsibilities: _alias declaration usage context_. **/
export type RuntimeBuiltinAliasDeclarationContext = {
	readonly declaration: ts.VariableDeclaration;
	readonly usage: ts.Node;
	readonly declaration_list: ts.VariableDeclarationList;
};
