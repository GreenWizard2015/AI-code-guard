import type { JestAssertionShapeAstAdapterDependencies } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/assertions/types";
import type { JestMatcherAccessContract } from "src/testing_protocols";
import type { TypeScriptAstExpressionLiteralAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _Jest matcher access decoding_, _AST access memoization_. **/
export class JestMatcherAccess implements JestMatcherAccessContract {
	private readonly _member_names: WeakMap<ts.Expression, string>;
	private readonly _string_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _adapters: JestAssertionShapeAstAdapterDependencies;

	/** Responsibilities: _element matcher literal text_. **/
	private element_literal_text(argument: ts.Expression): string {
		const expressions = this._adapters.expressions;
		let current = argument;
		while (expressions.wrappers.is_parenthesized_expression(current)) {
			current = current.expression;
		}
		if (this._string_literals.is_string_literal(current)) {
			return current.text;
		}
		const template = this._string_literals.static_template({ node: current });
		return template.map(
			(node) => node.text,
			() => "",
		);
	}

	/** Responsibilities: _literal element matcher name_. **/
	private element_member_name(member_access: ts.Expression): string {
		if (!this._expression_shape.is_element_access(member_access)) {
			return "";
		}
		if (member_access.argumentExpression === undefined) {
			return "";
		}
		return this.element_literal_text(member_access.argumentExpression);
	}

	/** Responsibilities: _literal matcher member extraction_. **/
	private literal_member_name(member_access: ts.Expression): string {
		const expressions = this._adapters.expressions;
		if (expressions.shape.is_property_access(member_access)) {
			return member_access.name.text;
		}
		return this.element_member_name(member_access);
	}

	/** Responsibilities: _matcher access cache ownership_. **/
	public constructor(adapters: JestAssertionShapeAstAdapterDependencies) {
		this._member_names = new WeakMap<ts.Expression, string>();
		this._string_literals = adapters.expressions.literals;
		this._expression_shape = adapters.expressions.shape;
		this._adapters = adapters;
	}

	/** Responsibilities: _known matcher member extraction_. **/
	public member_name(access_expression: ts.Expression): string {
		const cached = this._member_names.get(access_expression);
		if (cached !== undefined) {
			return cached;
		}
		const name = this.literal_member_name(access_expression);
		if (name.length > 0) {
			this._member_names.set(access_expression, name);
		}
		return name;
	}

	/** Responsibilities: _matcher receiver lookup_. **/
	public receiver(receiver_source: ts.Expression): ts.Expression {
		const expressions = this._adapters.expressions.shape;
		if (expressions.is_property_access(receiver_source)) {
			return receiver_source.expression;
		}
		if (expressions.is_element_access(receiver_source)) {
			return receiver_source.expression;
		}
		return receiver_source;
	}

	/** Responsibilities: _matcher receiver availability_. **/
	public receiver_available(candidate: ts.Expression): boolean {
		const expressions = this._adapters.expressions;
		if (expressions.shape.is_property_access(candidate)) {
			return candidate.name.text.length > 0;
		}
		if (!expressions.shape.is_element_access(candidate)) {
			return false;
		}
		const computed_member = candidate.argumentExpression;
		if (computed_member === undefined) {
			return false;
		}
		return expressions.wrappers.is_expression(computed_member);
	}
}
