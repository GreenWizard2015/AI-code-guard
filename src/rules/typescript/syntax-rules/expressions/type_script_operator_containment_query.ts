import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _operator node containment query_, _nested operand containment_. **/
export class TypeScriptOperatorContainmentQuery {
	private readonly _parent: ts.Node;
	private readonly _nested_node: ts.Node;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _argument containment_. **/
	private argument_list(call_expression: ts.CallExpression): boolean {
		if (call_expression.expression === this._nested_node) {
			return true;
		}
		return call_expression.arguments.some((item) => item === this._nested_node);
	}

	/** Responsibilities: _await void operand containment_. **/
	private await_void_contains(): boolean {
		const await_contains_operand = this._typescript.syntax.await_expression(this._parent).visit(
			(await_expression) => await_expression.expression === this._nested_node,
			() => false,
		);
		if (await_contains_operand) {
			return true;
		}
		return this._typescript.syntax.void_expression(this._parent).visit(
			(void_expression) => void_expression.expression === this._nested_node,
			() => false,
		);
	}

	/** Responsibilities: _assertion unary operand containment_. **/
	private assertion_unary_contains(): boolean {
		const non_null_contains = this._typescript.expression_shape.non_null_expression(this._parent).visit(
			(non_null_expression) => non_null_expression.expression === this._nested_node,
			() => false,
		);
		if (non_null_contains) {
			return true;
		}
		return this._typescript.syntax.prefix_unary_expression(this._parent).visit(
			(prefix_expression) => prefix_expression.operand === this._nested_node,
			() => false,
		);
	}

	/** Responsibilities: _assertion containment_. **/
	private assertion(): boolean {
		const as_contains = this._typescript.expression_construction.as_expression(this._parent).visit(
			(as_expression) => as_expression.expression === this._nested_node,
			() => false,
		);
		if (as_contains) {
			return true;
		}
		const type_assertion_contains = this._typescript.expression_shape.type_assertion_expression(this._parent).visit(
			(type_assertion) => type_assertion.expression === this._nested_node,
			() => false,
		);
		if (type_assertion_contains) {
			return true;
		}
		return this._typescript.expression_construction.satisfies_expression(this._parent).visit(
			(satisfies) => satisfies.expression === this._nested_node,
			() => false,
		);
	}

	/** Responsibilities: _constructor expression containment_. **/
	private new_expression(construction: ts.NewExpression): boolean {
		if (construction.expression === this._nested_node) {
			return true;
		}
		const arguments_list = construction.arguments;
		if (arguments_list === undefined) {
			return false;
		}
		return arguments_list.some((argument) => argument === this._nested_node);
	}

	/** Responsibilities: _conditional operand containment_. **/
	private conditional_contains(): boolean {
		return this._typescript.expression_construction.conditional_expression(this._parent).visit(
			(conditional_expression) => {
				const condition_contains = conditional_expression.condition === this._nested_node;
				const true_branch_contains = conditional_expression.whenTrue === this._nested_node;
				const false_branch_contains = conditional_expression.whenFalse === this._nested_node;
				return condition_contains || true_branch_contains || false_branch_contains;
			},
			() => false,
		);
	}

	/** Responsibilities: _binary operand containment_. **/
	private binary_contains(): boolean {
		return this._typescript.expression_construction.binary_expression(this._parent).visit(
			(binary) => binary.left === this._nested_node || binary.right === this._nested_node,
			() => false,
		);
	}

	/** Responsibilities: _member access containment_. **/
	private access_contains(): boolean {
		return this._typescript.expression_shape.property_access_expression(this._parent).visit(
			(property_access) => property_access.expression === this._nested_node,
			() =>
				this._typescript.expression_construction.element_access_expression(this._parent).visit(
					(element_access) =>
						element_access.expression === this._nested_node || element_access.argumentExpression === this._nested_node,
					() => false,
				),
		);
	}

	/** Responsibilities: _invocation operand containment_. **/
	private invocation_contains(): boolean {
		const call_contains = this._typescript.expression_construction.call_expression(this._parent).visit(
			(call) => this.argument_list(call),
			() => false,
		);
		if (call_contains) {
			return true;
		}
		const new_contains = this._typescript.expression_construction.new_expression(this._parent).visit(
			(construction) => this.new_expression(construction),
			() => false,
		);
		if (new_contains) {
			return true;
		}
		return this.conditional_contains();
	}

	/** Responsibilities: _operator containment query initialization_. **/
	public constructor(parent: ts.Node, nested_node: ts.Node, typescript: TypeScriptModuleAdapterDependencies) {
		this._parent = parent;
		this._nested_node = nested_node;
		this._typescript = typescript;
	}

	/** Responsibilities: _specialized operator containment_. **/
	public specialized_contains(): boolean {
		return this.binary_contains() || this.access_contains() || this.invocation_contains();
	}

	/** Responsibilities: _operator node containment_. **/
	public fallback_contains(): boolean {
		return this.await_void_contains() || this.assertion_unary_contains() || this.assertion();
	}
}
