import type { UnnecessaryUndefinedCheckContract } from "src/analysis_protocols";
import type { UnnecessaryUndefinedCheckAdapters, UnnecessaryUndefinedCheckOptions } from "src/analysis_protocols";
import { UNDEFINED_TYPE_NAME } from "src/constants";
import { RULE_IDS } from "src/linting/constants";
import { PROPERTY_STATE_REQUIRED } from "src/rules/constants";
import { AstPropertyType } from "src/rules/typescript/syntax-rules/ast/ast_property_type";
import type { AstPropertyTypeContract } from "src/source_protocols";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type { CallableRuleAppender } from "src/types";
import ts from "typescript";

/** Responsibilities: _undefined checks_, _field types_. **/
export class UnnecessaryUndefinedCheck implements UnnecessaryUndefinedCheckContract {
	private readonly _comparison_operators: Set<ts.SyntaxKind>;
	private readonly _resolver: AstPropertyTypeContract;
	private readonly _append_rule: CallableRuleAppender;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;

	/** Responsibilities: _classification binary expressions compare_. **/
	private is_undefined_comparison(undefined_test: ts.BinaryExpression): boolean {
		const operator = undefined_test.operatorToken.kind;
		if (this._comparison_operators.has(operator)) {
			return true;
		}
		return false;
	}

	/** Responsibilities: _expression resolution validation_. **/
	private checked_expression(operand_comparison: ts.BinaryExpression): ts.Expression {
		if (this._expression_shape.is_identifier(operand_comparison.left)) {
			if (operand_comparison.left.text === UNDEFINED_TYPE_NAME) {
				return operand_comparison.right;
			}
		}
		if (this._expression_shape.is_identifier(operand_comparison.right)) {
			if (operand_comparison.right.text === UNDEFINED_TYPE_NAME) {
				return operand_comparison.left;
			}
		}
		return operand_comparison;
	}

	/** Responsibilities: _static element field names_. **/
	private element_name(node: ts.ElementAccessExpression): string {
		const argument = node.argumentExpression;
		if (argument === undefined) {
			return "";
		}
		const key = this.unwrapped_key(argument);
		if (this._expression_literals.is_string_literal(key)) {
			return key.text;
		}
		const template = this._expression_literals.static_template({ node: key });
		return template.map(
			(node) => node.text,
			() => "",
		);
	}

	/** Responsibilities: _unwrapping static element key_. **/
	private unwrapped_key(expression: ts.Expression): ts.Expression {
		let current = expression;
		let unwrapped = this.wrapper_expression(current);
		while (unwrapped !== current) {
			current = unwrapped;
			unwrapped = this.wrapper_expression(current);
		}
		return current;
	}

	/** Responsibilities: _wrapped expression child_. **/
	private wrapper_expression(expression: ts.Expression): ts.Expression {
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

	/** Responsibilities: _known field lookup_. **/
	private required_field(receiver: ts.Expression, property_name: string): boolean {
		if (!this._expression_shape.is_identifier(receiver)) {
			return false;
		}
		if (property_name === "") {
			return false;
		}
		return this._resolver.field_state(receiver, property_name) === PROPERTY_STATE_REQUIRED;
	}

	/** Responsibilities: _known field expressions_. **/
	private required_field_expression(property_expression: ts.Expression): boolean {
		const unwrapped_expression = this.unwrapped_key(property_expression);
		if (this._expression_shape.is_property_access(unwrapped_expression)) {
			return this.required_field(unwrapped_expression.expression, unwrapped_expression.name.text);
		}
		if (!this._expression_shape.is_element_access(unwrapped_expression)) {
			return false;
		}
		return this.required_field(unwrapped_expression.expression, this.element_name(unwrapped_expression));
	}

	/** Responsibilities: _classification undefined comparison targets_. **/
	private is_unnecessary_comparison(candidate_comparison: ts.BinaryExpression): boolean {
		if (!this.is_undefined_comparison(candidate_comparison)) {
			return false;
		}
		const checked_value = this.checked_expression(candidate_comparison);
		return this.required_field_expression(checked_value);
	}

	/** Responsibilities: _classification property access known_. **/
	private is_unnecessary_access(optional_access: ts.PropertyAccessExpression): boolean {
		if (optional_access.questionDotToken === undefined) {
			return false;
		}
		const receiver = this.unwrapped_key(optional_access.expression);
		if (!this._expression_shape.is_identifier(receiver)) {
			return false;
		}
		return this._resolver.field_state(receiver, optional_access.name.text) === PROPERTY_STATE_REQUIRED;
	}

	/** Responsibilities: _optional element access classification_. **/
	private unnecessary_element(optional_access: ts.ElementAccessExpression): boolean {
		if (optional_access.questionDotToken === undefined) {
			return false;
		}
		return this.required_field(optional_access.expression, this.element_name(optional_access));
	}

	/** Responsibilities: _initialization source property state_. **/
	public constructor(options: UnnecessaryUndefinedCheckOptions) {
		this._comparison_operators = new Set([
			ts.SyntaxKind.EqualsEqualsEqualsToken,
			ts.SyntaxKind.ExclamationEqualsEqualsToken,
			ts.SyntaxKind.EqualsEqualsToken,
			ts.SyntaxKind.ExclamationEqualsToken,
		]);
		const adapters: UnnecessaryUndefinedCheckAdapters = options.ast_adapters;
		this._expression_shape = adapters.expressions.shape;
		this._expression_literals = adapters.expressions.literals;
		this._expression_wrappers = adapters.expressions.wrappers;
		this._resolver = new AstPropertyType({
			source_file: options.source_file,
			source_resolver: options.source_resolver,
			module_exports: options.module_exports,
			source_index: options.source_index,
			expression_names: options.expression_names,
			ast_adapters: {
				expressions: adapters.expressions,
				module_bindings: options.ast_adapters.module_bindings,
				type_nodes: options.ast_adapters.type_nodes,
			},
		});
		this._append_rule = options.append_rule;
	}

	/** Responsibilities: _reporting node contains unnecessary_. **/
	public matches(candidate_node: ts.Node): boolean {
		if (this._expression_shape.is_binary_expression(candidate_node)) {
			return this.is_unnecessary_comparison(candidate_node);
		}
		if (!this._expression_shape.is_property_access(candidate_node)) {
			if (!this._expression_shape.is_element_access(candidate_node)) {
				return false;
			}
			return this.unnecessary_element(candidate_node);
		}
		return this.is_unnecessary_access(candidate_node);
	}

	/** Responsibilities: _aggregation diagnostic node violates_. **/
	public append(candidate_node: ts.Node): void {
		if (this.matches(candidate_node)) {
			this._append_rule(candidate_node, RULE_IDS.unnecessary_undefined_check);
		}
	}
}
