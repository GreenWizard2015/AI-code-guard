import { TypeScriptModuleMatchResult } from "src/parser/type_script_ast/type_script_module_match_result";
import type {
	CallableTypeScriptAstChildVisitor,
	TypeScriptModuleMatchResultAdapterProtocol,
	TypeScriptModuleSyntaxAdapterProtocol,
	TypeScriptModuleTraversalAdapterProtocol,
	TypeScriptTypeSyntaxClassifierAdapterProtocol,
} from "src/type_script_module_match_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _TypeScript module syntax checks_, _AST child traversal_, _modifier access_. **/
export class TypeScriptModuleSyntaxAdapter
	implements TypeScriptModuleSyntaxAdapterProtocol, TypeScriptModuleTraversalAdapterProtocol
{
	private readonly _type_classifier: TypeScriptTypeSyntaxClassifierAdapterProtocol;

	/** Responsibilities: _syntax adapter initialization_. **/
	public constructor(type_classifier: TypeScriptTypeSyntaxClassifierAdapterProtocol) {
		this._type_classifier = type_classifier;
	}

	/** Responsibilities: _literal type classification delegation_. **/
	public literal_type_node(literal_candidate: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.LiteralTypeNode> {
		return this._type_classifier.literal_type_node(literal_candidate);
	}

	/** Responsibilities: _parenthesized type classification delegation_. **/
	public parenthesized_type_node(parenthesized_candidate: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ParenthesizedTypeNode> {
		return this._type_classifier.parenthesized_type_node(parenthesized_candidate);
	}

	/** Responsibilities: _type literal classification delegation_. **/
	public type_literal_node(type_literal_candidate: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeLiteralNode> {
		return this._type_classifier.type_literal_node(type_literal_candidate);
	}

	/** Responsibilities: _intersection type classification delegation_. **/
	public intersection_type_node(intersection_candidate: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.IntersectionTypeNode> {
		return this._type_classifier.intersection_type_node(intersection_candidate);
	}

	/** Responsibilities: _type reference classification delegation_. **/
	public type_reference_node(type_reference_candidate: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeReferenceNode> {
		return this._type_classifier.type_reference_node(type_reference_candidate);
	}

	/** Responsibilities: _array type classification delegation_. **/
	public array_type_node(array_candidate: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ArrayTypeNode> {
		return this._type_classifier.array_type_node(array_candidate);
	}

	/** Responsibilities: _type query classification delegation_. **/
	public type_query_node(query_candidate: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeQueryNode> {
		return this._type_classifier.type_query_node(query_candidate);
	}

	/** Responsibilities: _union type classification delegation_. **/
	public union_type_node(union_candidate: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.UnionTypeNode> {
		return this._type_classifier.union_type_node(union_candidate);
	}

	/** Responsibilities: _computed property name classification_. **/
	public computed_property_name(computed_name: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ComputedPropertyName> {
		const matched_values = new Map<boolean, ts.ComputedPropertyName>();
		if (ts.isComputedPropertyName(computed_name)) {
			matched_values.set(true, computed_name);
		}
		return new TypeScriptModuleMatchResult<ts.ComputedPropertyName>({ matched_values });
	}

	/** Responsibilities: _big integer literal classification_. **/
	public big_int_literal(big_int_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.BigIntLiteral> {
		const matched_values = new Map<boolean, ts.BigIntLiteral>();
		if (ts.isBigIntLiteral(big_int_node)) {
			matched_values.set(true, big_int_node);
		}
		return new TypeScriptModuleMatchResult<ts.BigIntLiteral>({ matched_values });
	}

	/** Responsibilities: _modifier capability classification_. **/
	public modifier_target(modifier_target_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.HasModifiers> {
		const matched_values = new Map<boolean, ts.HasModifiers>();
		if (ts.canHaveModifiers(modifier_target_node)) {
			matched_values.set(true, modifier_target_node);
		}
		return new TypeScriptModuleMatchResult<ts.HasModifiers>({ matched_values });
	}

	/** Responsibilities: _modifier retrieval_. **/
	public modifiers(node: ts.HasModifiers): readonly ts.Modifier[] {
		return ts.getModifiers(node) ?? [];
	}

	/** Responsibilities: _AST child traversal_. **/
	public for_each_child(parent_node: ts.Node, visit: CallableTypeScriptAstChildVisitor): void {
		ts.forEachChild(parent_node, visit);
	}

	/** Responsibilities: _identifier classification_. **/
	public identifier(identifier_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.Identifier> {
		const matched_values = new Map<boolean, ts.Identifier>();
		if (ts.isIdentifier(identifier_node)) {
			matched_values.set(true, identifier_node);
		}
		return new TypeScriptModuleMatchResult<ts.Identifier>({ matched_values });
	}

	/** Responsibilities: _expression type arguments_. **/
	public expression_type_arguments(type_arguments_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ExpressionWithTypeArguments> {
		const matched_values = new Map<boolean, ts.ExpressionWithTypeArguments>();
		if (ts.isExpressionWithTypeArguments(type_arguments_node)) {
			matched_values.set(true, type_arguments_node);
		}
		return new TypeScriptModuleMatchResult<ts.ExpressionWithTypeArguments>({ matched_values });
	}

	/** Responsibilities: _plain template literal classification_. **/
	public plain_template_literal(template_literal_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.NoSubstitutionTemplateLiteral> {
		const matched_values = new Map<boolean, ts.NoSubstitutionTemplateLiteral>();
		if (ts.isNoSubstitutionTemplateLiteral(template_literal_node)) {
			matched_values.set(true, template_literal_node);
		}
		return new TypeScriptModuleMatchResult<ts.NoSubstitutionTemplateLiteral>({ matched_values });
	}

	/** Responsibilities: _omitted expression classification_. **/
	public omitted_expression(omitted_expression_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.OmittedExpression> {
		const matched_values = new Map<boolean, ts.OmittedExpression>();
		if (ts.isOmittedExpression(omitted_expression_node)) {
			matched_values.set(true, omitted_expression_node);
		}
		return new TypeScriptModuleMatchResult<ts.OmittedExpression>({ matched_values });
	}

	/** Responsibilities: _numeric literal classification_. **/
	public numeric_literal(numeric_literal_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.NumericLiteral> {
		const matched_values = new Map<boolean, ts.NumericLiteral>();
		if (ts.isNumericLiteral(numeric_literal_node)) {
			matched_values.set(true, numeric_literal_node);
		}
		return new TypeScriptModuleMatchResult<ts.NumericLiteral>({ matched_values });
	}

	/** Responsibilities: _qualified name classification_. **/
	public qualified_name(qualified_name_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.QualifiedName> {
		const matched_values = new Map<boolean, ts.QualifiedName>();
		if (ts.isQualifiedName(qualified_name_node)) {
			matched_values.set(true, qualified_name_node);
		}
		return new TypeScriptModuleMatchResult<ts.QualifiedName>({ matched_values });
	}

	/** Responsibilities: _source file classification_. **/
	public source_file(source_file_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.SourceFile> {
		const matched_values = new Map<boolean, ts.SourceFile>();
		if (ts.isSourceFile(source_file_node)) {
			matched_values.set(true, source_file_node);
		}
		return new TypeScriptModuleMatchResult<ts.SourceFile>({ matched_values });
	}

	/** Responsibilities: _string literal classification_. **/
	public string_literal(string_literal_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.StringLiteral> {
		const matched_values = new Map<boolean, ts.StringLiteral>();
		if (ts.isStringLiteral(string_literal_node)) {
			matched_values.set(true, string_literal_node);
		}
		return new TypeScriptModuleMatchResult<ts.StringLiteral>({ matched_values });
	}

	/** Responsibilities: _string literal-like classification_. **/
	public string_literal_like(literal_like_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.StringLiteralLike> {
		const matched_values = new Map<boolean, ts.StringLiteralLike>();
		if (ts.isStringLiteralLike(literal_like_node)) {
			matched_values.set(true, literal_like_node);
		}
		return new TypeScriptModuleMatchResult<ts.StringLiteralLike>({ matched_values });
	}

	/** Responsibilities: _template expression classification_. **/
	public template_expression(template_expression_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TemplateExpression> {
		const matched_values = new Map<boolean, ts.TemplateExpression>();
		if (ts.isTemplateExpression(template_expression_node)) {
			matched_values.set(true, template_expression_node);
		}
		return new TypeScriptModuleMatchResult<ts.TemplateExpression>({ matched_values });
	}

	/** Responsibilities: _template span classification_. **/
	public template_span(template_span_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TemplateSpan> {
		const matched_values = new Map<boolean, ts.TemplateSpan>();
		if (ts.isTemplateSpan(template_span_node)) {
			matched_values.set(true, template_span_node);
		}
		return new TypeScriptModuleMatchResult<ts.TemplateSpan>({ matched_values });
	}

	/** Responsibilities: _tagged template classification_. **/
	public tagged_template_expression(tagged_template_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TaggedTemplateExpression> {
		const matched_values = new Map<boolean, ts.TaggedTemplateExpression>();
		if (ts.isTaggedTemplateExpression(tagged_template_node)) {
			matched_values.set(true, tagged_template_node);
		}
		return new TypeScriptModuleMatchResult<ts.TaggedTemplateExpression>({ matched_values });
	}

	/** Responsibilities: _await expression classification_. **/
	public await_expression(await_expression_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.AwaitExpression> {
		const matched_values = new Map<boolean, ts.AwaitExpression>();
		if (ts.isAwaitExpression(await_expression_node)) {
			matched_values.set(true, await_expression_node);
		}
		return new TypeScriptModuleMatchResult<ts.AwaitExpression>({ matched_values });
	}

	/** Responsibilities: _void expression classification_. **/
	public void_expression(void_expression_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.VoidExpression> {
		const matched_values = new Map<boolean, ts.VoidExpression>();
		if (ts.isVoidExpression(void_expression_node)) {
			matched_values.set(true, void_expression_node);
		}
		return new TypeScriptModuleMatchResult<ts.VoidExpression>({ matched_values });
	}

	/** Responsibilities: _prefix unary classification_. **/
	public prefix_unary_expression(prefix_unary_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.PrefixUnaryExpression> {
		const matched_values = new Map<boolean, ts.PrefixUnaryExpression>();
		if (ts.isPrefixUnaryExpression(prefix_unary_node)) {
			matched_values.set(true, prefix_unary_node);
		}
		return new TypeScriptModuleMatchResult<ts.PrefixUnaryExpression>({ matched_values });
	}

	/** Responsibilities: _postfix unary classification_. **/
	public postfix_unary_expression(postfix_unary_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.PostfixUnaryExpression> {
		const matched_values = new Map<boolean, ts.PostfixUnaryExpression>();
		if (ts.isPostfixUnaryExpression(postfix_unary_node)) {
			matched_values.set(true, postfix_unary_node);
		}
		return new TypeScriptModuleMatchResult<ts.PostfixUnaryExpression>({ matched_values });
	}
}
