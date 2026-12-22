import type { CallableTypeScriptAstChildVisitor, TypeScriptModuleMatchResultAdapterProtocol, TypeScriptModuleSyntaxAdapterProtocol, TypeScriptModuleTraversalAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import {
	TypeScriptModuleMatchResult,
} from "src/parser/type_script_ast/type_script_module_match_result";
import ts from "typescript";

/** Responsibilities: _TypeScript module syntax checks_, _AST child traversal_, _modifier access_. **/
export class TypeScriptModuleSyntaxAdapter
	implements TypeScriptModuleSyntaxAdapterProtocol, TypeScriptModuleTraversalAdapterProtocol
{


	/** Responsibilities: _computed property name classification_. **/
	public computed_property_name(computed_name: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ComputedPropertyName> {
		if (ts.isComputedPropertyName(computed_name)) {
			return new TypeScriptModuleMatchResult<ts.ComputedPropertyName>({ matched_values: new Map<boolean, ts.ComputedPropertyName>([[true, computed_name]]) });
		}
		return new TypeScriptModuleMatchResult<ts.ComputedPropertyName>({ matched_values: new Map<boolean, ts.ComputedPropertyName>() });
	}

	/** Responsibilities: _big integer literal classification_. **/
	public big_int_literal(big_int: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.BigIntLiteral> {
		if (ts.isBigIntLiteral(big_int)) {
			return new TypeScriptModuleMatchResult<ts.BigIntLiteral>({ matched_values: new Map<boolean, ts.BigIntLiteral>([[true, big_int]]) });
		}
		return new TypeScriptModuleMatchResult<ts.BigIntLiteral>({ matched_values: new Map<boolean, ts.BigIntLiteral>() });
	}

	/** Responsibilities: _modifier capability classification_. **/
	public modifier_target(modifier_target_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.HasModifiers> {
		if (ts.canHaveModifiers(modifier_target_node)) {
			return new TypeScriptModuleMatchResult<ts.HasModifiers>({ matched_values: new Map<boolean, ts.HasModifiers>([[true, modifier_target_node]]) });
		}
		return new TypeScriptModuleMatchResult<ts.HasModifiers>({ matched_values: new Map<boolean, ts.HasModifiers>() });
	}

	/** Responsibilities: _modifier retrieval_. **/
	public modifiers(node: ts.HasModifiers): readonly ts.Modifier[] {
		return ts.getModifiers(node) ?? [];
	}

	/** Responsibilities: _AST child traversal_. **/
	public for_each_child(parent_node: ts.Node, visit: CallableTypeScriptAstChildVisitor): void {
		ts.forEachChild(parent_node, visit);
	}

	/** Responsibilities: _TypeScript syntax operation_. **/
	public identifier(identifier_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.Identifier> {
		if (ts.isIdentifier(identifier_node)) {
			return new TypeScriptModuleMatchResult<ts.Identifier>({ matched_values: new Map<boolean, ts.Identifier>([[true, identifier_node]]) });
		}
		return new TypeScriptModuleMatchResult<ts.Identifier>({ matched_values: new Map<boolean, ts.Identifier>() });
	}

	/** Responsibilities: _TypeScript syntax operation_. **/
	public expression_type_arguments(expression_type_args: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ExpressionWithTypeArguments> {
		if (ts.isExpressionWithTypeArguments(expression_type_args)) {
			return new TypeScriptModuleMatchResult<ts.ExpressionWithTypeArguments>({ matched_values: new Map<boolean, ts.ExpressionWithTypeArguments>([[true, expression_type_args]]) });
		}
		return new TypeScriptModuleMatchResult<ts.ExpressionWithTypeArguments>({ matched_values: new Map<boolean, ts.ExpressionWithTypeArguments>() });
	}

	/** Responsibilities: _TypeScript syntax operation_. **/
	public plain_template_literal(plain_template: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.NoSubstitutionTemplateLiteral> {
		if (ts.isNoSubstitutionTemplateLiteral(plain_template)) {
			return new TypeScriptModuleMatchResult<ts.NoSubstitutionTemplateLiteral>({ matched_values: new Map<boolean, ts.NoSubstitutionTemplateLiteral>([[true, plain_template]]) });
		}
		return new TypeScriptModuleMatchResult<ts.NoSubstitutionTemplateLiteral>({ matched_values: new Map<boolean, ts.NoSubstitutionTemplateLiteral>() });
	}

	/** Responsibilities: _omitted expression classification_. **/
	public omitted_expression(omitted_expression_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.OmittedExpression> {
		if (ts.isOmittedExpression(omitted_expression_node)) {
			return new TypeScriptModuleMatchResult<ts.OmittedExpression>({ matched_values: new Map<boolean, ts.OmittedExpression>([[true, omitted_expression_node]]) });
		}
		return new TypeScriptModuleMatchResult<ts.OmittedExpression>({ matched_values: new Map<boolean, ts.OmittedExpression>() });
	}

	/** Responsibilities: _TypeScript syntax operation_. **/
	public numeric_literal(numeric_literal_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.NumericLiteral> {
		if (ts.isNumericLiteral(numeric_literal_node)) {
			return new TypeScriptModuleMatchResult<ts.NumericLiteral>({ matched_values: new Map<boolean, ts.NumericLiteral>([[true, numeric_literal_node]]) });
		}
		return new TypeScriptModuleMatchResult<ts.NumericLiteral>({ matched_values: new Map<boolean, ts.NumericLiteral>() });
	}

	/** Responsibilities: _TypeScript syntax operation_. **/
	public qualified_name(qualified_name_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.QualifiedName> {
		if (ts.isQualifiedName(qualified_name_node)) {
			return new TypeScriptModuleMatchResult<ts.QualifiedName>({ matched_values: new Map<boolean, ts.QualifiedName>([[true, qualified_name_node]]) });
		}
		return new TypeScriptModuleMatchResult<ts.QualifiedName>({ matched_values: new Map<boolean, ts.QualifiedName>() });
	}

	/** Responsibilities: _TypeScript syntax operation_. **/
	public source_file(source_file_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.SourceFile> {
		if (ts.isSourceFile(source_file_node)) {
			return new TypeScriptModuleMatchResult<ts.SourceFile>({ matched_values: new Map<boolean, ts.SourceFile>([[true, source_file_node]]) });
		}
		return new TypeScriptModuleMatchResult<ts.SourceFile>({ matched_values: new Map<boolean, ts.SourceFile>() });
	}

	/** Responsibilities: _TypeScript syntax operation_. **/
	public string_literal(string_literal_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.StringLiteral> {
		if (ts.isStringLiteral(string_literal_node)) {
			return new TypeScriptModuleMatchResult<ts.StringLiteral>({ matched_values: new Map<boolean, ts.StringLiteral>([[true, string_literal_node]]) });
		}
		return new TypeScriptModuleMatchResult<ts.StringLiteral>({ matched_values: new Map<boolean, ts.StringLiteral>() });
	}

	/** Responsibilities: _TypeScript syntax operation_. **/
	public string_literal_like(string_like: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.StringLiteralLike> {
		if (ts.isStringLiteralLike(string_like)) {
			return new TypeScriptModuleMatchResult<ts.StringLiteralLike>({ matched_values: new Map<boolean, ts.StringLiteralLike>([[true, string_like]]) });
		}
		return new TypeScriptModuleMatchResult<ts.StringLiteralLike>({ matched_values: new Map<boolean, ts.StringLiteralLike>() });
	}

	/** Responsibilities: _TypeScript syntax operation_. **/
	public template_expression(template_expression_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TemplateExpression> {
		if (ts.isTemplateExpression(template_expression_node)) {
			return new TypeScriptModuleMatchResult<ts.TemplateExpression>({ matched_values: new Map<boolean, ts.TemplateExpression>([[true, template_expression_node]]) });
		}
		return new TypeScriptModuleMatchResult<ts.TemplateExpression>({ matched_values: new Map<boolean, ts.TemplateExpression>() });
	}

	/** Responsibilities: _template span classification_. **/
	public template_span(template_span_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TemplateSpan> {
		if (ts.isTemplateSpan(template_span_node)) {
			return new TypeScriptModuleMatchResult<ts.TemplateSpan>({ matched_values: new Map<boolean, ts.TemplateSpan>([[true, template_span_node]]) });
		}
		return new TypeScriptModuleMatchResult<ts.TemplateSpan>({ matched_values: new Map<boolean, ts.TemplateSpan>() });
	}

	/** Responsibilities: _tagged template classification_. **/
	public tagged_template_expression(tagged_template: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TaggedTemplateExpression> {
		if (ts.isTaggedTemplateExpression(tagged_template)) {
			return new TypeScriptModuleMatchResult<ts.TaggedTemplateExpression>({ matched_values: new Map<boolean, ts.TaggedTemplateExpression>([[true, tagged_template]]) });
		}
		return new TypeScriptModuleMatchResult<ts.TaggedTemplateExpression>({ matched_values: new Map<boolean, ts.TaggedTemplateExpression>() });
	}

	/** Responsibilities: _TypeScript syntax operation_. **/
	public literal_type_node(literal_type: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.LiteralTypeNode> {
		if (ts.isLiteralTypeNode(literal_type)) {
			return new TypeScriptModuleMatchResult<ts.LiteralTypeNode>({ matched_values: new Map<boolean, ts.LiteralTypeNode>([[true, literal_type]]) });
		}
		return new TypeScriptModuleMatchResult<ts.LiteralTypeNode>({ matched_values: new Map<boolean, ts.LiteralTypeNode>() });
	}

	/** Responsibilities: _TypeScript syntax operation_. **/
	public parenthesized_type_node(parenthesized_type: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ParenthesizedTypeNode> {
		if (ts.isParenthesizedTypeNode(parenthesized_type)) {
			return new TypeScriptModuleMatchResult<ts.ParenthesizedTypeNode>({ matched_values: new Map<boolean, ts.ParenthesizedTypeNode>([[true, parenthesized_type]]) });
		}
		return new TypeScriptModuleMatchResult<ts.ParenthesizedTypeNode>({ matched_values: new Map<boolean, ts.ParenthesizedTypeNode>() });
	}

	/** Responsibilities: _TypeScript syntax operation_. **/
	public type_literal_node(type_literal: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeLiteralNode> {
		if (ts.isTypeLiteralNode(type_literal)) {
			return new TypeScriptModuleMatchResult<ts.TypeLiteralNode>({ matched_values: new Map<boolean, ts.TypeLiteralNode>([[true, type_literal]]) });
		}
		return new TypeScriptModuleMatchResult<ts.TypeLiteralNode>({ matched_values: new Map<boolean, ts.TypeLiteralNode>() });
	}

	/** Responsibilities: _intersection type classification_. **/
	public intersection_type_node(intersection_type: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.IntersectionTypeNode> {
		if (ts.isIntersectionTypeNode(intersection_type)) {
			return new TypeScriptModuleMatchResult<ts.IntersectionTypeNode>({ matched_values: new Map<boolean, ts.IntersectionTypeNode>([[true, intersection_type]]) });
		}
		return new TypeScriptModuleMatchResult<ts.IntersectionTypeNode>({ matched_values: new Map<boolean, ts.IntersectionTypeNode>() });
	}

	/** Responsibilities: _TypeScript syntax operation_. **/
	public type_node(type_node_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeNode> {
		if (ts.isTypeNode(type_node_node)) {
			return new TypeScriptModuleMatchResult<ts.TypeNode>({ matched_values: new Map<boolean, ts.TypeNode>([[true, type_node_node]]) });
		}
		return new TypeScriptModuleMatchResult<ts.TypeNode>({ matched_values: new Map<boolean, ts.TypeNode>() });
	}

	/** Responsibilities: _TypeScript syntax operation_. **/
	public type_reference_node(type_reference: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeReferenceNode> {
		if (ts.isTypeReferenceNode(type_reference)) {
			return new TypeScriptModuleMatchResult<ts.TypeReferenceNode>({ matched_values: new Map<boolean, ts.TypeReferenceNode>([[true, type_reference]]) });
		}
		return new TypeScriptModuleMatchResult<ts.TypeReferenceNode>({ matched_values: new Map<boolean, ts.TypeReferenceNode>() });
	}

	/** Responsibilities: _array type classification_. **/
	public array_type_node(array_type: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ArrayTypeNode> {
		if (ts.isArrayTypeNode(array_type)) {
			return new TypeScriptModuleMatchResult<ts.ArrayTypeNode>({ matched_values: new Map<boolean, ts.ArrayTypeNode>([[true, array_type]]) });
		}
		return new TypeScriptModuleMatchResult<ts.ArrayTypeNode>({ matched_values: new Map<boolean, ts.ArrayTypeNode>() });
	}

	/** Responsibilities: _TypeScript syntax operation_. **/
	public type_query_node(type_query: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeQueryNode> {
		if (ts.isTypeQueryNode(type_query)) {
			return new TypeScriptModuleMatchResult<ts.TypeQueryNode>({ matched_values: new Map<boolean, ts.TypeQueryNode>([[true, type_query]]) });
		}
		return new TypeScriptModuleMatchResult<ts.TypeQueryNode>({ matched_values: new Map<boolean, ts.TypeQueryNode>() });
	}

	/** Responsibilities: _TypeScript syntax operation_. **/
	public union_type_node(union_type: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.UnionTypeNode> {
		if (ts.isUnionTypeNode(union_type)) {
			return new TypeScriptModuleMatchResult<ts.UnionTypeNode>({ matched_values: new Map<boolean, ts.UnionTypeNode>([[true, union_type]]) });
		}
		return new TypeScriptModuleMatchResult<ts.UnionTypeNode>({ matched_values: new Map<boolean, ts.UnionTypeNode>() });
	}

	/** Responsibilities: _await expression classification_. **/
	public await_expression(await_expression_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.AwaitExpression> {
		if (ts.isAwaitExpression(await_expression_node)) {
			return new TypeScriptModuleMatchResult<ts.AwaitExpression>({ matched_values: new Map<boolean, ts.AwaitExpression>([[true, await_expression_node]]) });
		}
		return new TypeScriptModuleMatchResult<ts.AwaitExpression>({ matched_values: new Map<boolean, ts.AwaitExpression>() });
	}

	/** Responsibilities: _void expression classification_. **/
	public void_expression(void_expression_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.VoidExpression> {
		if (ts.isVoidExpression(void_expression_node)) {
			return new TypeScriptModuleMatchResult<ts.VoidExpression>({ matched_values: new Map<boolean, ts.VoidExpression>([[true, void_expression_node]]) });
		}
		return new TypeScriptModuleMatchResult<ts.VoidExpression>({ matched_values: new Map<boolean, ts.VoidExpression>() });
	}

	/** Responsibilities: _prefix unary expression classification_. **/
	public prefix_unary_expression(prefix_unary: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.PrefixUnaryExpression> {
		if (ts.isPrefixUnaryExpression(prefix_unary)) {
			return new TypeScriptModuleMatchResult<ts.PrefixUnaryExpression>({ matched_values: new Map<boolean, ts.PrefixUnaryExpression>([[true, prefix_unary]]) });
		}
		return new TypeScriptModuleMatchResult<ts.PrefixUnaryExpression>({ matched_values: new Map<boolean, ts.PrefixUnaryExpression>() });
	}

	/** Responsibilities: _postfix unary expression classification_. **/
	public postfix_unary_expression(postfix_unary: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.PostfixUnaryExpression> {
		if (ts.isPostfixUnaryExpression(postfix_unary)) {
			return new TypeScriptModuleMatchResult<ts.PostfixUnaryExpression>({ matched_values: new Map<boolean, ts.PostfixUnaryExpression>([[true, postfix_unary]]) });
		}
		return new TypeScriptModuleMatchResult<ts.PostfixUnaryExpression>({ matched_values: new Map<boolean, ts.PostfixUnaryExpression>() });
	}
}
