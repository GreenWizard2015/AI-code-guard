import type { JestFrameworkApiMatcherAdapters } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/types";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _Jest namespace inventory_, _framework API matching_. **/
export class JestFrameworkApiMatcher {
	private readonly _namespaces: ReadonlySet<string>;
	private readonly _known_namespaces: ReadonlySet<string>;
	private readonly _modifiers: ReadonlySet<string>;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;

	/** Responsibilities: _framework API wrappers_. **/
	private unwrap_expression(expression: ts.Expression): ts.Expression {
		let candidate = expression;
		while (true) {
			if (this._expression_shape.is_call_expression(candidate)) {
				candidate = candidate.expression;
				continue;
			}
			if (!this._expression_shape.is_property_access(candidate)) {
				return candidate;
			}
			if (this._modifiers.has(candidate.name.text)) {
				candidate = candidate.expression;
				continue;
			}
			return candidate;
		}
	}

	/** Responsibilities: _namespace property API matching_. **/
	private property_api(expression: ts.PropertyAccessExpression, names: ReadonlySet<string>): boolean {
		if (!names.has(expression.name.text)) {
			return false;
		}
		if (!this._expression_shape.is_identifier(expression.expression)) {
			return false;
		}
		return this.recognizes_namespace(expression.expression.text);
	}

	/** Responsibilities: _namespace element API matching_. **/
	private element_api(expression: ts.ElementAccessExpression, names: Iterable<string>): boolean {
		const argument = expression.argumentExpression;
		if (argument === undefined) {
			return false;
		}
		const string_like = this._expression_literals.string_like({ node: argument });
		const name_set = new Set(names);
		const matched_name = string_like.map(
			(node) => node.text,
			() => undefined,
		);
		if (matched_name === undefined || !name_set.has(matched_name)) {
			return false;
		}
		if (!this._expression_shape.is_identifier(expression.expression)) {
			return false;
		}
		return this.recognizes_namespace(expression.expression.text);
	}

	/** Responsibilities: _framework API matcher state_. **/
	public constructor(
		namespaces: ReadonlySet<string>,
		known_namespaces: ReadonlySet<string>,
		modifiers: ReadonlySet<string>,
		adapters: JestFrameworkApiMatcherAdapters,
	) {
		this._namespaces = namespaces;
		this._known_namespaces = known_namespaces;
		this._modifiers = modifiers;
		this._expression_shape = adapters.expressions.shape;
		this._expression_literals = adapters.expressions.literals;
	}

	/** Responsibilities: _recognized Jest namespace lookup_. **/
	public recognizes_namespace(namespace_name: string): boolean {
		return this._namespaces.has(namespace_name) || this._known_namespaces.has(namespace_name);
	}

	/** Responsibilities: _framework API recognition_. **/
	public matches_framework_api(expression: ts.Expression, api_names: ReadonlySet<string>): boolean {
		const candidate = this.unwrap_expression(expression);
		if (this._expression_shape.is_identifier(candidate)) {
			return api_names.has(candidate.text);
		}
		if (this._expression_shape.is_property_access(candidate)) {
			return this.property_api(candidate, api_names);
		}
		if (this._expression_shape.is_element_access(candidate)) {
			return this.element_api(candidate, api_names);
		}
		return false;
	}
}
