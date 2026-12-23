import type { StructuredValueRulesContract } from "src/runtime_protocols";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _structured key resolution_, _value expression classification_. **/
export class StructuredValueRules implements StructuredValueRulesContract {
	private readonly _static_expression_values: StaticExpressionValuesContract;
	private readonly _structured_names: Set<string>;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _key wrapper removal_. **/
	private key_wrapper(expression: ts.Expression): ts.Expression {
		if (this._expression_wrappers.is_parenthesized_expression(expression)) {
			return expression.expression;
		}
		if (this._expression_wrappers.is_non_null(expression)) {
			return expression.expression;
		}
		if (this._expression_wrappers.is_as_expression(expression)) {
			return expression.expression;
		}
		if (this._expression_wrappers.is_type_assertion(expression)) {
			return expression.expression;
		}
		if (this._expression_wrappers.is_satisfies_expression(expression)) {
			return expression.expression;
		}
		return expression;
	}

	/** Responsibilities: _structured key unwrapping_. **/
	private unwrapped_key(expression: ts.Expression): ts.Expression {
		let current_expression = expression;
		let next_expression = this.key_wrapper(current_expression);
		while (next_expression !== current_expression) {
			current_expression = next_expression;
			next_expression = this.key_wrapper(current_expression);
		}
		return current_expression;
	}

	/** Responsibilities: _structured value rule initialization_. **/
	public constructor(
		static_expression_values: StaticExpressionValuesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._structured_names = new Set(["structuredContent", "unwrap_tool_result"]);
		this._static_expression_values = static_expression_values;
		this._expression_wrappers = ast_adapters.expressions.wrappers;
		this._expression_literals = ast_adapters.expressions.literals;
		this._expression_shape = ast_adapters.expressions.shape;
	}

	/** Responsibilities: _structured result key_. **/
	public structured_key(node: ts.ElementAccessExpression): string {
		const argument = node.argumentExpression;
		if (argument === undefined) {
			return "";
		}
		const key = this.unwrapped_key(argument);
		if (this._expression_literals.is_string_literal(key)) {
			return key.text;
		}
		const template = this._expression_literals.static_template({ node: key });
		const template_text = template.map(
			(node) => node.text,
			() => undefined,
		);
		if (template_text !== undefined) {
			return template_text;
		}
		return this._static_expression_values.value(argument, node);
	}

	/** Responsibilities: _structured result value_. **/
	public structured_value(node: ts.Node): boolean {
		if (this._expression_shape.is_identifier(node)) {
			return this._structured_names.has(node.text);
		}
		if (!this._expression_shape.is_element_access(node)) {
			return false;
		}
		const key = this.structured_key(node);
		if (key.length === 0) {
			return false;
		}
		return this._structured_names.has(key);
	}
}
