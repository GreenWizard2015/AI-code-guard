import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _arithmetic operator grouping_, _mixed precedence detection_. **/
export class TypeScriptArithmeticPrecedence {
	private readonly _arithmetic_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _classification arithmetic parent_. **/
	private parent_group(node: ts.BinaryExpression): boolean {
		return this._typescript.expression_shape.parenthesized_expression(node.parent).visit(
			() => false,
			() => this.binary_group(node.parent),
		);
	}

	/** Responsibilities: _classification arithmetic binary_. **/
	private binary_group(node: ts.Node): boolean {
		return this._typescript.expression_construction.binary_expression(node).visit(
			(binary) => this._arithmetic_kinds.has(binary.operatorToken.kind),
			() => false,
		);
	}

	/** Responsibilities: _collection arithmetic operators_. **/
	private append_operators(node: ts.Expression, operators: Set<ts.SyntaxKind>, root_parenthesized: boolean): void {
		const parenthesized = this._typescript.expression_shape.parenthesized_expression(node).visit(
			() => true,
			() => false,
		);
		if (parenthesized && !root_parenthesized) {
			return;
		}
		this._typescript.expression_construction.binary_expression(node).visit(
			(binary) => {
				if (!this._arithmetic_kinds.has(binary.operatorToken.kind)) {
					return;
				}
				operators.add(binary.operatorToken.kind);
				this.append_operators(binary.left, operators, false);
				this.append_operators(binary.right, operators, false);
			},
			() => undefined,
		);
	}

	/** Responsibilities: _arithmetic precedence policy ownership_. **/
	public constructor(arithmetic_kinds: ReadonlySet<ts.SyntaxKind>, typescript: TypeScriptModuleAdapterDependencies) {
		this._arithmetic_kinds = arithmetic_kinds;
		this._typescript = typescript;
	}
	/** Responsibilities: _public operation_. **/
	public arithmetic_operators(node: ts.Expression): ReadonlySet<ts.SyntaxKind> {
		const operators = new Set<ts.SyntaxKind>();
		const root_parenthesized = this._typescript.expression_shape.parenthesized_expression(node.parent).visit(
			() => true,
			() => false,
		);
		this.append_operators(node, operators, root_parenthesized);
		return operators;
	}

	/** Responsibilities: _mixed arithmetic operator detection_. **/
	public mixed_operator(node: ts.Node): boolean {
		return this._typescript.expression_construction.binary_expression(node).visit(
			(binary) => {
				const is_arithmetic = this._arithmetic_kinds.has(binary.operatorToken.kind);
				if (!is_arithmetic) {
					return false;
				}
				if (this.parent_group(binary)) {
					return false;
				}
				return this.arithmetic_operators(binary).size > 1;
			},
			() => false,
		);
	}
}
