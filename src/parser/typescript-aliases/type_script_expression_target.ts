import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptExpressionNormalizerContract } from "src/typescript_runtime_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _expression target identity_, _transparent expression normalization_. **/
export class TypeScriptExpressionTarget implements TypeScriptExpressionNormalizerContract {
	private readonly _target_name: string;
	private readonly _declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;

	/** Responsibilities: _assertion wrapper removal_. **/
	private assertion_child(assertion_expression: ts.Expression): ts.Expression {
		if (this._expression_wrappers.is_as_expression(assertion_expression)) {
			return assertion_expression.expression;
		}
		if (this._expression_wrappers.is_type_assertion(assertion_expression)) {
			return assertion_expression.expression;
		}
		if (this._expression_wrappers.is_satisfies_expression(assertion_expression)) {
			return assertion_expression.expression;
		}
		return assertion_expression;
	}

	/** Responsibilities: _runtime wrapper removal_. **/
	private runtime_child(runtime_expression: ts.Expression): ts.Expression {
		if (this._expression_wrappers.is_await_expression(runtime_expression)) {
			return runtime_expression.expression;
		}
		if (this._expression_wrappers.is_parenthesized_expression(runtime_expression)) {
			return runtime_expression.expression;
		}
		if (this._expression_wrappers.is_non_null(runtime_expression)) {
			return runtime_expression.expression;
		}
		return runtime_expression;
	}

	/** Responsibilities: _transparent expression normalization_. **/
	private transparent_child(wrapped_expression: ts.Expression): ts.Expression {
		const assertion = this.assertion_child(wrapped_expression);
		if (assertion !== wrapped_expression) {
			return assertion;
		}
		return this.runtime_child(wrapped_expression);
	}

	/** Responsibilities: _member path parent resolution_. **/
	private member_parent(member_expression: ts.Expression): ts.Expression {
		if (this._expression_shape.is_property_access(member_expression)) {
			return this._declaration_index.normalize_expression(member_expression.expression, this);
		}
		if (this._expression_shape.is_element_access(member_expression)) {
			return this._declaration_index.normalize_expression(member_expression.expression, this);
		}
		return member_expression;
	}

	/** Responsibilities: _static element member name_. **/
	private element_member_name(expression: ts.ElementAccessExpression): string {
		if (expression.argumentExpression === undefined) {
			return "";
		}
		const key = this._declaration_index.normalize_expression(expression.argumentExpression, this);
		if (this._expression_literals.is_string_literal(key)) {
			return key.text;
		}
		const static_template = this._expression_literals.static_template({ node: key });
		return static_template.map(
			(node) => node.text,
			() => "",
		);
	}

	/** Responsibilities: _dotted target path recognition_. **/
	private matches_member_path(path_expression: ts.Expression): boolean {
		const segments = this._target_name.split(".");
		if (segments.includes("")) {
			return false;
		}
		let current = this._declaration_index.normalize_expression(path_expression, this);
		for (let index = segments.length - 1; index > 0; index -= 1) {
			if (this.member_name(current) !== segments[index]) {
				return false;
			}
			current = this.member_parent(current);
		}
		if (!this._expression_shape.is_identifier(current)) {
			return false;
		}
		return current.text === segments[0];
	}

	/** Responsibilities: _static expression member name_. **/
	private member_name(member_expression: ts.Expression): string {
		if (this._expression_shape.is_property_access(member_expression)) {
			return member_expression.name.text;
		}
		if (this._expression_shape.is_element_access(member_expression)) {
			return this.element_member_name(member_expression);
		}
		return "";
	}

	/** Responsibilities: _expression target initialization_. **/
	public constructor(
		target_name: string,
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_adapters: TypeScriptAstExpressionAdapterDependencies,
	) {
		this._target_name = target_name;
		this._declaration_index = declaration_index;
		this._expression_shape = expression_adapters.shape;
		this._expression_wrappers = expression_adapters.wrappers;
		this._expression_literals = expression_adapters.literals;
	}

	/** Responsibilities: _transparent wrapper traversal_. **/
	public normalize_uncached(expression: ts.Expression): ts.Expression {
		let current = expression;
		let child = this.transparent_child(current);
		while (child !== current) {
			current = child;
			child = this.transparent_child(current);
		}
		return current;
	}

	/** Responsibilities: _target identity matching_. **/
	public matches(candidate_expression: ts.Expression): boolean {
		if (this._target_name === "*") {
			return true;
		}
		if (this._target_name === "this") {
			return candidate_expression.kind === ts.SyntaxKind.ThisKeyword;
		}
		if (this._target_name.includes(".")) {
			return this.matches_member_path(candidate_expression);
		}
		if (!this._expression_shape.is_identifier(candidate_expression)) {
			return false;
		}
		return candidate_expression.text === this._target_name;
	}
}
