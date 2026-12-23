import type { TypeScriptExpressionOperatorContainmentContract } from "src/rules/typescript/syntax-rules/expressions/protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptExpressionContainersContract } from "src/typescript_analysis_protocols";
import ts from "typescript";

/** Responsibilities: _expression boundary classification_, _nested expression lookup_. **/
export class TypeScriptExpressionContainers implements TypeScriptExpressionContainersContract {
	private readonly _container_kinds: Set<ts.SyntaxKind>;
	private readonly _nested_cache: WeakMap<ts.Node, boolean>;
	private readonly _operator_containment: TypeScriptExpressionOperatorContainmentContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _collection member membership_. **/
	private collection_literal(collection: ts.Node, collection_member: ts.Node): boolean {
		return this._typescript.expression_shape.object_literal_expression(collection).visit(
			(literal) => literal.properties.some((property) => property === collection_member),
			() =>
				this._typescript.expression_construction.array_literal_expression(collection).visit(
					(literal) => literal.elements.some((element) => element === collection_member),
					() =>
						this._typescript.expression_construction.spread_element(collection).visit(
							(spread) => spread.expression === collection_member,
							() =>
								this._typescript.expression_shape.spread_assignment(collection).visit(
									(spread) => spread.expression === collection_member,
									() => false,
								),
						),
				),
		);
	}

	/** Responsibilities: _template expression containment_. **/
	private template(template_node: ts.Node, embedded_expression: ts.Node): boolean {
		return this._typescript.syntax.template_span(template_node).visit(
			(span) => span.expression === embedded_expression,
			() =>
				this._typescript.syntax.template_expression(template_node).visit(
					(expression) => expression.templateSpans.some((span) => span === embedded_expression),
					() =>
						this._typescript.syntax.tagged_template_expression(template_node).visit(
							(expression) => expression.tag === embedded_expression || expression.template === embedded_expression,
							() => false,
						),
				),
		);
	}

	/** Responsibilities: _literal expression membership_. **/
	private literal_contains(parent_container: ts.Node, nested_node: ts.Node): boolean {
		return this._typescript.expression_shape.property_assignment(parent_container).visit(
			(property) => property.initializer === nested_node,
			() =>
				this._typescript.expression_shape.shorthand_property_assignment(parent_container).visit(
					(property) => property.name === nested_node,
					() => this.collection_literal(parent_container, nested_node),
				),
		);
	}

	/** Responsibilities: _expression container initialization_. **/
	public constructor(
		operator_containment: TypeScriptExpressionOperatorContainmentContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._nested_cache = new WeakMap<ts.Node, boolean>();
		this._operator_containment = operator_containment;
		this._typescript = typescript;
		this._container_kinds = new Set([
			ts.SyntaxKind.ParenthesizedExpression,
			ts.SyntaxKind.BinaryExpression,
			ts.SyntaxKind.PropertyAssignment,
			ts.SyntaxKind.ShorthandPropertyAssignment,
			ts.SyntaxKind.ObjectLiteralExpression,
			ts.SyntaxKind.ArrayLiteralExpression,
			ts.SyntaxKind.SpreadElement,
			ts.SyntaxKind.SpreadAssignment,
			ts.SyntaxKind.CallExpression,
			ts.SyntaxKind.PropertyAccessExpression,
			ts.SyntaxKind.ElementAccessExpression,
			ts.SyntaxKind.ConditionalExpression,
			ts.SyntaxKind.AwaitExpression,
			ts.SyntaxKind.PrefixUnaryExpression,
			ts.SyntaxKind.VoidExpression,
			ts.SyntaxKind.NonNullExpression,
			ts.SyntaxKind.AsExpression,
			ts.SyntaxKind.TypeAssertionExpression,
			ts.SyntaxKind.SatisfiesExpression,
			ts.SyntaxKind.TemplateSpan,
			ts.SyntaxKind.TemplateExpression,
			ts.SyntaxKind.TaggedTemplateExpression,
			ts.SyntaxKind.NewExpression,
		]);
	}

	/** Responsibilities: _nested container_. **/
	public nested(candidate: ts.Node): boolean {
		const cached = this._nested_cache.get(candidate);
		if (cached !== undefined) {
			return cached;
		}
		const nested = this._container_kinds.has(candidate.kind) && candidate.parent !== undefined;
		this._nested_cache.set(candidate, nested);
		return nested;
	}

	/** Responsibilities: _expression containment_. **/
	public contains(parent_container: ts.Node, nested_node: ts.Node): boolean {
		if (!this.nested(parent_container)) {
			return false;
		}
		const parenthesized = this._typescript.expression_shape.parenthesized_expression(parent_container).visit(
			() => true,
			() => false,
		);
		if (parenthesized) {
			return true;
		}
		if (this._operator_containment.handles(parent_container)) {
			return this._operator_containment.contains(parent_container, nested_node);
		}
		if (this.literal_contains(parent_container, nested_node)) {
			return true;
		}
		return this.template(parent_container, nested_node);
	}
}
