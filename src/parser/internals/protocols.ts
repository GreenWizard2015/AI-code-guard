import type ts from "typescript";

/** Responsibilities: _conditional expression unwrapping contract_. **/
export interface TypeScriptConditionExpressionContract {
	unwrap(expression: ts.Expression): ts.Expression;
}
