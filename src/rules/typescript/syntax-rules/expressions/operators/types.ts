import type { TypeScriptStaticExpressionScopeIndexContract } from "src/parser/analysis/protocols";
import type { TypeScriptConditionExpressionContract } from "src/parser/internals/protocols";
import type { TypeScriptStructuralDowncastContract } from "src/rules/typescript/syntax-rules/expressions/protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptMembershipAliasScope } from "src/typescript_analysis_types";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _membership alias candidate operations_. **/
export interface MembershipAliasCandidateContract {
	append_alias(alias_declaration: ts.VariableDeclaration, alias_scope: TypeScriptMembershipAliasScope): boolean;
	invalid(expression: ts.Expression, membership_file: ts.SourceFile): boolean;
}

/** Responsibilities: _membership object alias operations_. **/
export interface MembershipAliasObjectValueContract {
	append_object_alias(
		object_declaration: ts.VariableDeclaration,
		object_scope: TypeScriptMembershipAliasScope,
	): boolean;
	object_value(expression: ts.Expression, object_scope: TypeScriptMembershipAliasScope): ts.Expression;
}

/** Responsibilities: _membership alias scope collection_. **/
export interface MembershipAliasScopeCollectorContract {
	collect_scope(lexical_scope_node: ts.Node, enclosing_file: ts.SourceFile): ReadonlySet<string>;
}

/** Responsibilities: _callable feature detection_, _constructor identity detection_, _prototype call detection_. **/
export interface TypeScriptCallableOperatorAnalysisContract {
	callable_feature(node: ts.Node): boolean;
	constructor_identity_comparison(node: ts.BinaryExpression): boolean;
	prototype_check(call: ts.CallExpression): boolean;
}

/** Responsibilities: _callable feature dependencies_. **/
export type TypeScriptCallableOperatorAnalysisOptions = {
	readonly condition_expression: TypeScriptConditionExpressionContract;
	readonly declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	readonly expression_names: ExpressionNamesContract;
	readonly scope_index: TypeScriptStaticExpressionScopeIndexContract;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _expression operator dependencies_. **/
export type TypeScriptExpressionOperatorRulesOptions = {
	readonly alias_scope_collector: MembershipAliasScopeCollectorContract;
	readonly membership_candidates: MembershipAliasCandidateContract;
	readonly condition_expression: TypeScriptConditionExpressionContract;
	readonly callable_analysis: TypeScriptCallableOperatorAnalysisContract;
	readonly protocol_downcast: TypeScriptStructuralDowncastContract;
	readonly typescript: TypeScriptModuleAdapterDependencies;
};
