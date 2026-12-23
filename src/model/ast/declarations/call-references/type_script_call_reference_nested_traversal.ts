import type {
	TypeScriptCallReferenceExpressionAppenderContract,
	TypeScriptCallReferenceNestedTraversalContract,
} from "src/parser/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptCallExpressionInspectorContract } from "src/typescript_analysis_protocols";
import type ts from "typescript";

/** Responsibilities: _nested expression traversal_, _invocation argument expansion_. **/
export class TypeScriptCallReferenceNestedTraversal implements TypeScriptCallReferenceNestedTraversalContract {
	private readonly _expression_inspector: TypeScriptCallExpressionInspectorContract;
	private readonly _reference_appender: TypeScriptCallReferenceExpressionAppenderContract;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _invocation argument expressions traversal_. **/
	private append_argument_values(arguments_list: readonly ts.Expression[], argument_owner: string): void {
		for (const argument of arguments_list) {
			if (this._expression_shape.is_spread_element(argument)) {
				this._reference_appender.append_expression_reference(argument.expression, {
					current_owner: argument_owner,
					is_bound: false,
					is_call: false,
				});
				continue;
			}
			this._reference_appender.append_expression_reference(argument, {
				current_owner: argument_owner,
				is_bound: false,
				is_call: false,
			});
		}
	}

	/** Responsibilities: _construction target classification_. **/
	private supported_target(expression: ts.Expression): boolean {
		if (this._expression_shape.is_identifier(expression)) {
			return true;
		}
		return this._expression_shape.is_property_access(expression);
	}

	/** Responsibilities: _nested traversal dependencies_. **/
	public constructor(
		expression_inspector: TypeScriptCallExpressionInspectorContract,
		reference_appender: TypeScriptCallReferenceExpressionAppenderContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._expression_inspector = expression_inspector;
		this._reference_appender = reference_appender;
		this._expression_shape = ast_adapters.expressions.shape;
	}

	/** Responsibilities: _nested object values traversal_. **/
	public append_nested_values(container: ts.Node, nested_owner: string): void {
		if (this._expression_shape.is_array_literal(container)) {
			this.append_argument_values(container.elements, nested_owner);
			return;
		}
		if (this._expression_shape.is_call_expression(container)) {
			this.append_argument_values(container.arguments, nested_owner);
			return;
		}
		if (this._expression_shape.is_new_expression(container)) {
			if (container.arguments !== undefined) {
				this.append_argument_values(container.arguments, nested_owner);
			}
		}
	}

	/** Responsibilities: _aggregation constructor references inspection_. **/
	public append_new_node(construction: ts.NewExpression, construction_owner: string): void {
		this.append_nested_values(construction, construction_owner);
		if (this.supported_target(construction.expression)) {
			this._reference_appender.append_expression_reference(construction.expression, {
				current_owner: construction_owner,
				is_bound: false,
				is_call: false,
			});
		}
	}

	/** Responsibilities: _aggregation callable target invocation_. **/
	public append_call_target(invocation: ts.CallExpression, invocation_owner: string): void {
		for (const bound_expression of this._expression_inspector.bind_target(invocation)) {
			this._reference_appender.append_expression_reference(bound_expression, {
				current_owner: invocation_owner,
				is_bound: true,
				is_call: false,
			});
			return;
		}
		if (this._reference_appender.supported_reference(invocation.expression)) {
			this._reference_appender.append_expression_reference(invocation.expression, {
				current_owner: invocation_owner,
				is_bound: false,
				is_call: true,
			});
		}
	}
}
