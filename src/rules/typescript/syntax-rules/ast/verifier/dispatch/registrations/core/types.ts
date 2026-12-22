import type { TypeScriptConditionExpressionContract } from "src/parser/internals/protocols";
import type { TypeScriptStaticExpressionScopeIndexContract } from "src/parser/analysis/protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";

/** Responsibilities: _expression operator context_. **/
export type TypeScriptExpressionOperatorContext = {
	readonly expression_names: ExpressionNamesContract;
	readonly condition_expression: TypeScriptConditionExpressionContract;
	readonly scope_index: TypeScriptStaticExpressionScopeIndexContract;
};


