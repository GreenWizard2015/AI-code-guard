import { MatchedTypeScriptNode } from "src/rules/typescript/syntax-rules/ast/adapters/matched_type_script_node";
import { UnmatchedTypeScriptNode } from "src/rules/typescript/syntax-rules/ast/adapters/unmatched_type_script_node";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptExpressionNodeQuery,
	TypeScriptNodeMatchAdapterProtocol,
	TypeScriptThisExpressionQuery,
} from "src/type_script_ast_expression_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _TypeScript expression classification_, _TypeScript expression kind narrowing_. **/
export class TypeScriptAstExpressionShapeAdapter
	implements TypeScriptAstExpressionShapeAdapterProtocol, TypeScriptAstExpressionLiteralAdapterProtocol
{
	/** Responsibilities: _computed property name detection_. **/
	public is_computed_name(node: ts.Node): TypeScriptNodeMatchAdapterProtocol<ts.ComputedPropertyName> {
		if (ts.isComputedPropertyName(node)) {
			return new MatchedTypeScriptNode(node);
		}
		return new UnmatchedTypeScriptNode<ts.ComputedPropertyName>(node);
	}

	/** Responsibilities: _assignment operator classification_. **/
	public assignment_operator(operator: ts.SyntaxKind): boolean {
		return operator >= ts.SyntaxKind.FirstAssignment && operator <= ts.SyntaxKind.LastAssignment;
	}

	/** Responsibilities: _array literal detection_. **/
	public is_array_literal(node: ts.Node): node is ts.ArrayLiteralExpression {
		return ts.isArrayLiteralExpression(node);
	}

	/** Responsibilities: _numeric literal classification_. **/
	public is_numeric_literal(node: ts.Node): node is ts.NumericLiteral {
		return ts.isNumericLiteral(node);
	}

	/** Responsibilities: _static template classification_. **/
	public static_template(
		query: TypeScriptExpressionNodeQuery,
	): TypeScriptNodeMatchAdapterProtocol<ts.NoSubstitutionTemplateLiteral> {
		const { node } = query;
		if (ts.isNoSubstitutionTemplateLiteral(node)) {
			return new MatchedTypeScriptNode(node);
		}
		return new UnmatchedTypeScriptNode<ts.NoSubstitutionTemplateLiteral>(node);
	}

	/** Responsibilities: _string literal classification_. **/
	public is_string_literal(node: ts.Node): node is ts.StringLiteral {
		return ts.isStringLiteral(node);
	}

	/** Responsibilities: _string-like literal classification_. **/
	public string_like(query: TypeScriptExpressionNodeQuery): TypeScriptNodeMatchAdapterProtocol<ts.StringLiteralLike> {
		const { node } = query;
		if (ts.isStringLiteralLike(node)) {
			return new MatchedTypeScriptNode(node);
		}
		return new UnmatchedTypeScriptNode<ts.StringLiteralLike>(node);
	}

	/** Responsibilities: _binary expression detection_. **/
	public is_binary_expression(node: ts.Node): node is ts.BinaryExpression {
		return ts.isBinaryExpression(node);
	}

	/** Responsibilities: _call expression detection_. **/
	public is_call_expression(node: ts.Node): node is ts.CallExpression {
		return ts.isCallExpression(node);
	}

	/** Responsibilities: _element access detection_. **/
	public is_element_access(node: ts.Node): node is ts.ElementAccessExpression {
		return ts.isElementAccessExpression(node);
	}

	/** Responsibilities: _identifier detection_. **/
	public is_identifier(node: ts.Node): node is ts.Identifier {
		return ts.isIdentifier(node);
	}

	/** Responsibilities: _new expression detection_. **/
	public is_new_expression(node: ts.Node): node is ts.NewExpression {
		return ts.isNewExpression(node);
	}

	/** Responsibilities: _omitted expression detection_. **/
	public is_omitted_expression(node: ts.Node): node is ts.OmittedExpression {
		return ts.isOmittedExpression(node);
	}

	/** Responsibilities: _object literal detection_. **/
	public is_object_literal(node: ts.Node): node is ts.ObjectLiteralExpression {
		return ts.isObjectLiteralExpression(node);
	}

	/** Responsibilities: _property access detection_. **/
	public is_property_access(node: ts.Node): node is ts.PropertyAccessExpression {
		return ts.isPropertyAccessExpression(node);
	}

	/** Responsibilities: _property assignment detection_. **/
	public is_property_assignment(node: ts.Node): node is ts.PropertyAssignment {
		return ts.isPropertyAssignment(node);
	}

	/** Responsibilities: _spread element detection_. **/
	public is_spread_element(node: ts.Node): node is ts.SpreadElement {
		return ts.isSpreadElement(node);
	}

	/** Responsibilities: _object spread assignment detection_. **/
	public is_spread_assignment(node: ts.Node): node is ts.SpreadAssignment {
		return ts.isSpreadAssignment(node);
	}

	/** Responsibilities: _shorthand assignment detection_. **/
	public is_shorthand_assignment(node: ts.Node): node is ts.ShorthandPropertyAssignment {
		return ts.isShorthandPropertyAssignment(node);
	}

	/** Responsibilities: _template expression detection_. **/
	public is_template_expression(node: ts.Node): node is ts.TemplateExpression {
		return ts.isTemplateExpression(node);
	}

	/** Responsibilities: _this expression classification_. **/
	public this_expression(query: TypeScriptThisExpressionQuery): boolean {
		return query.node.kind === ts.SyntaxKind.ThisKeyword;
	}
}
