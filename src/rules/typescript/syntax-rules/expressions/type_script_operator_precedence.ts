import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptOperatorPrecedenceContract } from "src/typescript_analysis_protocols";
import ts from "typescript";

/** Responsibilities: _boolean precedence_, _arithmetic precedence_. **/
export class TypeScriptOperatorPrecedence implements TypeScriptOperatorPrecedenceContract {
	private readonly _operator_kinds: Set<ts.SyntaxKind>;
	private readonly _comparison_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	/** Responsibilities: _classification binary expression parent_. **/
	private parent_group(binary_expression: ts.BinaryExpression): boolean {
		return this._typescript.expression_shape.parenthesized_expression(binary_expression.parent).visit(
			() => false,
			() =>
				this._typescript.expression_construction.binary_expression(binary_expression.parent).visit(
					(parent) => this._operator_kinds.has(parent.operatorToken.kind),
					() => false,
				),
		);
	}

	/** Responsibilities: _collection binary operators expression_. **/
	private append_binary_operators(
		operator_expression: ts.Expression,
		operators: Set<ts.SyntaxKind>,
		root_parenthesized = false,
	): void {
		if (root_parenthesized) {
			return;
		}
		this._typescript.expression_shape.parenthesized_expression(operator_expression).visit(() => undefined, () => this.append_boolean_operators(operator_expression, operators));
	}

	/** Responsibilities: _collection boolean operators expression_. **/
	private append_boolean_operators(boolean_expression: ts.Expression, operators: Set<ts.SyntaxKind>): void {
		this._typescript.syntax.prefix_unary_expression(boolean_expression).visit((prefix_expression) => {
				if (prefix_expression.operator === ts.SyntaxKind.ExclamationToken) {
					operators.add(prefix_expression.operator);
				}
			}, () => {
				this._typescript.expression_construction.binary_expression(boolean_expression).visit((binary_expression) => {
						if (!this._operator_kinds.has(binary_expression.operatorToken.kind)) {
						return;
					}
					operators.add(binary_expression.operatorToken.kind);
					this.append_binary_operators(binary_expression.left, operators);
					this.append_binary_operators(binary_expression.right, operators);
					}, () => undefined);
			});
	}

	/** Responsibilities: _detection binary expression mixing_. **/
	private mixed_operators(node: ts.BinaryExpression): boolean {
		const operators = new Set<ts.SyntaxKind>();
		this.append_binary_operators(node, operators);
		if (!operators.has(ts.SyntaxKind.ExclamationToken)) {
			return operators.size > 1;
		}
		return this.boolean_operator_count(node) >= 2 && operators.size > 1;
	}

	/** Responsibilities: _detection mixed operators node_. **/
	private mixed_group(root_candidate: ts.Node): boolean {
		return this._typescript.expression_construction.binary_expression(root_candidate).visit((binary_expression) => {
				if (!this._operator_kinds.has(binary_expression.operatorToken.kind)) {
					return false;
				}
				if (this.parent_group(binary_expression)) {
					return false;
				}
				return this.mixed_operators(binary_expression);
			}, () => false);
	}

	/** Responsibilities: _negation comparison boundary detection_. **/
	private negation_comparison_boundary(candidate: ts.Node): boolean {
		return this._typescript.expression_construction.binary_expression(candidate).visit((binary) => {
			if (!this._comparison_kinds.has(binary.operatorToken.kind)) {
				return false;
			}
			const left_negation = this._typescript.syntax.prefix_unary_expression(binary.left).visit(
				(prefix) => prefix.operator === ts.SyntaxKind.ExclamationToken &&
					this._typescript.expression_shape.parenthesized_expression(prefix.parent).visit(() => false, () => true),
				() => false,
			);
			if (left_negation) {
				return true;
			}
			return this._typescript.syntax.prefix_unary_expression(binary.right).visit(
				(prefix) => prefix.operator === ts.SyntaxKind.ExclamationToken &&
					this._typescript.expression_shape.parenthesized_expression(prefix.parent).visit(() => false, () => true),
				() => false,
			);
		}, () => false);
	}

	/** Responsibilities: _precedence group operator count_. **/
	/** Responsibilities: _field initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._typescript = typescript;
		this._operator_kinds = new Set([
			ts.SyntaxKind.AmpersandAmpersandToken,
			ts.SyntaxKind.BarBarToken,
			ts.SyntaxKind.ExclamationToken,
		]);
		this._comparison_kinds = new Set([
			ts.SyntaxKind.EqualsEqualsToken,
			ts.SyntaxKind.EqualsEqualsEqualsToken,
			ts.SyntaxKind.ExclamationEqualsToken,
			ts.SyntaxKind.ExclamationEqualsEqualsToken,
			ts.SyntaxKind.LessThanToken,
			ts.SyntaxKind.LessThanEqualsToken,
			ts.SyntaxKind.GreaterThanToken,
			ts.SyntaxKind.GreaterThanEqualsToken,
			ts.SyntaxKind.InKeyword,
			ts.SyntaxKind.InstanceOfKeyword,
		]);
	}
	/** Responsibilities: _public operation_. **/
	public boolean_operator_count(counted_expression: ts.Expression): number {
		return this._typescript.expression_shape.parenthesized_expression(counted_expression).visit(() => 0, () =>
				this._typescript.expression_construction.binary_expression(counted_expression).visit((binary_expression) => {
						if (!this._operator_kinds.has(binary_expression.operatorToken.kind)) {
							return 0;
						}
						const left_operator_count = this.boolean_operator_count(binary_expression.left);
						const right_operator_count = this.boolean_operator_count(binary_expression.right);
						return 1 + left_operator_count + right_operator_count;
					}, () =>
						this._typescript.syntax.prefix_unary_expression(counted_expression).visit((prefix_expression) => {
								if (prefix_expression.operator === ts.SyntaxKind.ExclamationToken) {
									return this.boolean_operator_count(prefix_expression.operand);
								}
								return 0;
							}, () => 0)));
	}

	/** Responsibilities: _reporting mixed boolean arithmetic_. **/
	public mixed_boolean_operator(reported_candidate: ts.Node): boolean {
		if (this.negation_comparison_boundary(reported_candidate)) {
			return true;
		}
		return this._typescript.expression_construction.binary_expression(reported_candidate).visit((binary_expression) => {
				if (!this._operator_kinds.has(binary_expression.operatorToken.kind)) {
					return false;
				}
				if (this.parent_group(binary_expression)) {
					return false;
				}
				return this.mixed_group(binary_expression);
			}, () => false);
	}
}
