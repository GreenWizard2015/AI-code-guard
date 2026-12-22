import type { TypeScriptAstExpressionWrapperAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _TypeScript expression wrapper classification_, _TypeScript expression operator classification_. **/
export class TypeScriptAstExpressionWrapperAdapter implements TypeScriptAstExpressionWrapperAdapterProtocol {
	/** Responsibilities: _increment operator classification_. **/
	public increment_operator(operator: ts.SyntaxKind): boolean {
		return operator === ts.SyntaxKind.PlusPlusToken;
	}

	/** Responsibilities: _decrement operator classification_. **/
	public decrement_operator(operator: ts.SyntaxKind): boolean {
		return operator === ts.SyntaxKind.MinusMinusToken;
	}

	/** Responsibilities: _assertion expression detection_. **/
	public is_as_expression(node: ts.Node): node is ts.AsExpression {
		return ts.isAsExpression(node);
	}

	/** Responsibilities: _await expression detection_. **/
	public is_await_expression(node: ts.Node): node is ts.AwaitExpression {
		return ts.isAwaitExpression(node);
	}

	/** Responsibilities: _conditional expression detection_. **/
	public is_conditional_expression(node: ts.Node): node is ts.ConditionalExpression {
		return ts.isConditionalExpression(node);
	}

	/** Responsibilities: _expression detection_. **/
	public is_expression(node: ts.Node): node is ts.Expression {
		return ts.isExpression(node);
	}

	/** Responsibilities: _non-null expression detection_. **/
	public is_non_null(node: ts.Node): node is ts.NonNullExpression {
		return ts.isNonNullExpression(node);
	}

	/** Responsibilities: _parenthesized expression detection_. **/
	public is_parenthesized_expression(node: ts.Node): node is ts.ParenthesizedExpression {
		return ts.isParenthesizedExpression(node);
	}

	/** Responsibilities: _postfix unary detection_. **/
	public is_postfix_unary(node: ts.Node): node is ts.PostfixUnaryExpression {
		return ts.isPostfixUnaryExpression(node);
	}

	/** Responsibilities: _prefix unary detection_. **/
	public is_prefix_unary(node: ts.Node): node is ts.PrefixUnaryExpression {
		return ts.isPrefixUnaryExpression(node);
	}

	/** Responsibilities: _satisfies expression detection_. **/
	public is_satisfies_expression(node: ts.Node): node is ts.SatisfiesExpression {
		return ts.isSatisfiesExpression(node);
	}

	/** Responsibilities: _type assertion detection_. **/
	public is_type_assertion(node: ts.Node): node is ts.TypeAssertion {
		return ts.isTypeAssertionExpression(node);
	}

	/** Responsibilities: _type query detection_. **/
	public is_type_of(node: ts.Node): node is ts.TypeOfExpression {
		return ts.isTypeOfExpression(node);
	}
}
