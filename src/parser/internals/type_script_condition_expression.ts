import type { TypeScriptConditionExpressionContract } from "src/parser/internals/protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _Boolean wrapper recognition_, _conditional expression unwrapping_. **/
export class TypeScriptConditionExpression implements TypeScriptConditionExpressionContract {
	private readonly _boolean_wrapper_name: string;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _Boolean wrapper removal_. **/
	private unwrap_boolean_wrapper(call: ts.CallExpression): ts.Expression {
		const called_expression = call.expression;
		return this._typescript.syntax.identifier(called_expression).visit(
			(identifier) => {
				if (identifier.text !== this._boolean_wrapper_name) {
					return call;
				}
				if (call.arguments.length !== 1) {
					return call;
				}
				return call.arguments.at(0) ?? call;
			},
			() => call,
		);
	}

	/** Responsibilities: _parenthesized condition removal_. **/
	private unwrap_parenthesized(candidate_expression: ts.Expression): ts.Expression {
		return this._typescript.expression_shape.parenthesized_expression(candidate_expression).visit(
			(value) => value.expression,
			() => candidate_expression,
		);
	}

	/** Responsibilities: _negated condition removal_. **/
	private unwrap_negation(candidate_expression: ts.Expression): ts.Expression {
		return this._typescript.syntax.prefix_unary_expression(candidate_expression).visit(
			(prefix_expression) => {
				if (prefix_expression.operator === ts.SyntaxKind.ExclamationToken) {
					return prefix_expression.operand;
				}
				return candidate_expression;
			},
			() => candidate_expression,
		);
	}

	/** Responsibilities: _conditional wrapper configuration_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies, boolean_wrapper_name = "Boolean") {
		this._typescript = typescript;
		this._boolean_wrapper_name = boolean_wrapper_name;
	}

	/** Responsibilities: _single conditional wrapper removal_. **/
	public unwrap_once(expression_to_unwrap: ts.Expression): ts.Expression {
		const parenthesized = this.unwrap_parenthesized(expression_to_unwrap);
		if (parenthesized !== expression_to_unwrap) {
			return parenthesized;
		}
		const negated = this.unwrap_negation(expression_to_unwrap);
		if (negated !== expression_to_unwrap) {
			return negated;
		}
		return this._typescript.expression_construction.call_expression(expression_to_unwrap).visit(
			(call) => this.unwrap_boolean_wrapper(call),
			() => expression_to_unwrap,
		);
	}

	/** Responsibilities: _conditional expression unwrapping_. **/
	public unwrap(expression_to_unwrap: ts.Expression): ts.Expression {
		let current = expression_to_unwrap;
		let next = this.unwrap_once(current);
		while (next !== current) {
			current = next;
			next = this.unwrap_once(current);
		}
		return current;
	}
}
