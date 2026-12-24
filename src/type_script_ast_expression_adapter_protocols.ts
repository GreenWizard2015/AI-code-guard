import type ts from "typescript";

/** Responsibilities: _node match state transitions_. **/
export interface TypeScriptNodeMatchVisitorContract<T extends ts.Node, Result> {
	matched(node: T): Result;
	unmatched(): Result;
}

/** Responsibilities: _matched node result mapping_. **/
export type CallableMatchedNodeMapper<T extends ts.Node, Result> = (node: T) => Result;

/** Responsibilities: _unmatched node result mapping_. **/
export type CallableUnmatchedNodeMapper<Result> = () => Result;

/** Responsibilities: _node match result protocol_. **/
export interface TypeScriptNodeMatchAdapterProtocol<T extends ts.Node> {
	matched(): boolean;
	candidate_node(): ts.Node;
	visit<Result>(visitor: TypeScriptNodeMatchVisitorContract<T, Result>): Result;
	map<Result>(matched: CallableMatchedNodeMapper<T, Result>, unmatched: CallableUnmatchedNodeMapper<Result>): Result;
}

/** Responsibilities: _expression node query_. **/
export type TypeScriptExpressionNodeQuery = {
	readonly node: ts.Node;
};

/** Responsibilities: _this expression query_. **/
export type TypeScriptThisExpressionQuery = {
	readonly node: ts.Expression;
};

/** Responsibilities: _expression shape predicates_. **/
export interface TypeScriptAstExpressionShapeAdapterProtocol {
	is_computed_name(node: ts.Node): TypeScriptNodeMatchAdapterProtocol<ts.ComputedPropertyName>;
	is_array_literal(node: ts.Node): node is ts.ArrayLiteralExpression;
	assignment_operator(operator: ts.SyntaxKind): boolean;
	is_binary_expression(node: ts.Node): node is ts.BinaryExpression;
	is_call_expression(node: ts.Node): node is ts.CallExpression;
	is_element_access(node: ts.Node): node is ts.ElementAccessExpression;
	is_identifier(node: ts.Node): node is ts.Identifier;
	is_new_expression(node: ts.Node): node is ts.NewExpression;
	is_omitted_expression(node: ts.Node): node is ts.OmittedExpression;
	is_object_literal(node: ts.Node): node is ts.ObjectLiteralExpression;
	is_property_access(node: ts.Node): node is ts.PropertyAccessExpression;
	is_property_assignment(node: ts.Node): node is ts.PropertyAssignment;
	is_spread_element(node: ts.Node): node is ts.SpreadElement;
	is_spread_assignment(node: ts.Node): node is ts.SpreadAssignment;
	is_shorthand_assignment(node: ts.Node): node is ts.ShorthandPropertyAssignment;
	is_template_expression(node: ts.Node): node is ts.TemplateExpression;
	this_expression(query: TypeScriptThisExpressionQuery): boolean;
}

/** Responsibilities: _expression wrapper predicates_. **/
export interface TypeScriptAstExpressionWrapperAdapterProtocol {
	is_as_expression(node: ts.Node): node is ts.AsExpression;
	is_await_expression(node: ts.Node): node is ts.AwaitExpression;
	is_conditional_expression(node: ts.Node): node is ts.ConditionalExpression;
	is_expression(node: ts.Node): node is ts.Expression;
	increment_operator(operator: ts.SyntaxKind): boolean;
	decrement_operator(operator: ts.SyntaxKind): boolean;
	is_non_null(node: ts.Node): node is ts.NonNullExpression;
	is_parenthesized_expression(node: ts.Node): node is ts.ParenthesizedExpression;
	is_postfix_unary(node: ts.Node): node is ts.PostfixUnaryExpression;
	is_prefix_unary(node: ts.Node): node is ts.PrefixUnaryExpression;
	is_satisfies_expression(node: ts.Node): node is ts.SatisfiesExpression;
	is_type_assertion(node: ts.Node): node is ts.TypeAssertion;
	is_type_of(node: ts.Node): node is ts.TypeOfExpression;
}

/** Responsibilities: _expression literal classification_. **/
export interface TypeScriptAstExpressionLiteralAdapterProtocol {
	is_numeric_literal(node: ts.Node): node is ts.NumericLiteral;
	static_template(
		query: TypeScriptExpressionNodeQuery,
	): TypeScriptNodeMatchAdapterProtocol<ts.NoSubstitutionTemplateLiteral>;
	is_string_literal(node: ts.Node): node is ts.StringLiteral;
	string_like(query: TypeScriptExpressionNodeQuery): TypeScriptNodeMatchAdapterProtocol<ts.StringLiteralLike>;
}
