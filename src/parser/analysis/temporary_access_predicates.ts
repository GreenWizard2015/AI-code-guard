import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TemporaryResultAccessAdapterProtocol } from "src/parser/analysis/protocols";
import ts from "typescript";

/** Responsibilities: _temporary access classification_, _receiver normalization_. **/
export class TemporaryAccessPredicates implements TemporaryResultAccessAdapterProtocol {
	private readonly _expressions: TypeScriptAstExpressionAdapterDependencies;

	/** Responsibilities: _temporary receiver wrapper removal_. **/
	private unwrap_receiver(receiver: ts.Expression): ts.Expression {
		if (this._expressions.wrappers.is_parenthesized_expression(receiver)) {
			return receiver.expression;
		}
		if (this._expressions.wrappers.is_as_expression(receiver)) {
			return receiver.expression;
		}
		if (this._expressions.wrappers.is_type_assertion(receiver)) {
			return receiver.expression;
		}
		if (this._expressions.wrappers.is_non_null(receiver)) {
			return receiver.expression;
		}
		if (this._expressions.wrappers.is_satisfies_expression(receiver)) {
			return receiver.expression;
		}
		return receiver;
	}

	/** Responsibilities: _temporary receiver normalization_. **/
	private normalized_receiver(receiver: ts.Expression): ts.Expression {
		let current = this.unwrap_receiver(receiver);
		while (true) {
			const next = this.unwrap_receiver(current);
			if (next === current) {
				return current;
			}
			current = next;
		}
	}

	/** Responsibilities: _temporary access receiver_. **/
	private accessed_receiver(expression: ts.Expression): ts.Expression {
		let receiver = this.normalized_receiver(expression);
		while (true) {
			if (this._expressions.shape.is_property_access(receiver)) {
				receiver = this.normalized_receiver(receiver.expression);
				continue;
			}
			if (this._expressions.shape.is_element_access(receiver)) {
				receiver = this.normalized_receiver(receiver.expression);
				continue;
			}
			break;
		}
		return receiver;
	}

	/** Responsibilities: _spread literal classification_. **/
	private spread_temporary(candidate: ts.Expression): boolean {
		if (this._expressions.shape.is_array_literal(candidate)) {
			return candidate.elements.some((element) => element.kind === ts.SyntaxKind.SpreadElement);
		}
		if (this._expressions.shape.is_object_literal(candidate)) {
			return candidate.properties.some((property) => property.kind === ts.SyntaxKind.SpreadAssignment);
		}
		return false;
	}

	/** Responsibilities: _temporary receiver classification_. **/
	private temporary_receiver(expression: ts.Expression): boolean {
		const receiver = this.accessed_receiver(expression);
		if (this._expressions.shape.is_new_expression(receiver)) {
			return true;
		}
		return this.spread_temporary(receiver);
	}

	/** Responsibilities: _indexed call receiver classification_. **/
	private call_index_receiver(access: ts.ElementAccessExpression): boolean {
		let receiver = this.normalized_receiver(access.expression);
		while (this._expressions.shape.is_property_access(receiver)) {
			receiver = this.normalized_receiver(receiver.expression);
		}
		return this._expressions.shape.is_call_expression(receiver);
	}

	/** Responsibilities: _temporary call member_. **/
	private temporary_call_access(node: ts.CallExpression): boolean {
		const expression = node.expression;
		if (this._expressions.shape.is_property_access(expression)) {
			return this.temporary_receiver(expression.expression);
		}
		if (this._expressions.shape.is_element_access(expression)) {
			return this.temporary_receiver(expression.expression);
		}
		return false;
	}

	/** Responsibilities: _temporary member access_. **/
	private temporary_member_access(access: ts.Expression): boolean {
		if (this._expressions.shape.is_property_access(access)) {
			if (!this.outermost_constructor_access(access)) {
				return false;
			}
			return this.temporary_receiver(access.expression);
		}
		if (!this._expressions.shape.is_element_access(access)) {
			return false;
		}
		if (this.call_index_receiver(access)) {
			return true;
		}
		if (!this.outermost_constructor_access(access)) {
			return false;
		}
		return this.temporary_receiver(access.expression);
	}

	/** Responsibilities: _outer constructor access_. **/
	private outermost_constructor_access(node: ts.Expression): boolean {
		const parent = node.parent;
		if (this._expressions.shape.is_property_access(parent) && parent.expression === node) {
			return false;
		}
		if (this._expressions.shape.is_element_access(parent) && parent.expression === node) {
			return false;
		}
		if (this._expressions.shape.is_call_expression(parent) && parent.expression === node) {
			return false;
		}
		return true;
	}

	/** Responsibilities: _temporary access initialization_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._expressions = ast_adapters.expressions;
	}

	/** Responsibilities: _temporary result access_. **/
	public temporary_result_access(expression_candidate: ts.Node): boolean {
		if (this._expressions.shape.is_call_expression(expression_candidate)) {
			return this.temporary_call_access(expression_candidate);
		}
		if (this._expressions.shape.is_property_access(expression_candidate)) {
			return this.temporary_member_access(expression_candidate);
		}
		if (this._expressions.shape.is_element_access(expression_candidate)) {
			return this.temporary_member_access(expression_candidate);
		}
		return false;
	}
}
