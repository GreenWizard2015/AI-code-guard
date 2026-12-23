import type { BooleanExpressionContract } from "src/runtime_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _non-boolean call analysis_, _conditional result caching_. **/
export class TypeScriptNonBooleanCallAnalysis {
	private readonly _boolean_expression: BooleanExpressionContract;
	private readonly _non_boolean_calls: WeakMap<ts.Node, boolean>;
	private readonly _conditional_results: WeakMap<ts.Node, boolean>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _non-boolean analysis setup_. **/
	public constructor(boolean_expression: BooleanExpressionContract, typescript: TypeScriptModuleAdapterDependencies) {
		this._boolean_expression = boolean_expression;
		this._typescript = typescript;
		this._non_boolean_calls = new WeakMap();
		this._conditional_results = new WeakMap();
	}

	/** Responsibilities: _nested non-boolean call detection_. **/
	public detects_nonboolean_call(expression_node: ts.Node, boolean_source_file: ts.SourceFile): boolean {
		const cached = this._non_boolean_calls.get(expression_node);
		if (cached !== undefined) {
			return cached;
		}
		let result = false;
		result = this._typescript.expression_construction.call_expression(expression_node).visit(
			(call) => !this._boolean_expression.boolean_call(call, boolean_source_file),
			() => false,
		);
		if (!result) {
			expression_node.forEachChild((child) => {
				if (!result) {
					result = this.detects_nonboolean_call(child, boolean_source_file);
				}
			});
		}
		this._non_boolean_calls.set(expression_node, result);
		return result;
	}

	/** Responsibilities: _non-boolean logical result_. **/
	public contains_non_boolean(expression_node: ts.Node, boolean_source_file: ts.SourceFile): boolean {
		const cached = this._conditional_results.get(expression_node);
		if (cached !== undefined) {
			return cached;
		}
		let result = false;
		result = this._typescript.expression_construction.binary_expression(expression_node).visit(
			(binary_expression) => {
				if (this._boolean_expression.logical_operator(binary_expression)) {
					return this.contains_non_boolean(binary_expression.right, boolean_source_file);
				}
				return this.detects_nonboolean_call(binary_expression, boolean_source_file);
			},
			() => this.detects_nonboolean_call(expression_node, boolean_source_file),
		);
		this._conditional_results.set(expression_node, result);
		return result;
	}
}
