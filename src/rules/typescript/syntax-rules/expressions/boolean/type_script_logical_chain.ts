import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _logical chain measurement_, _long chain detection_. **/
export class TypeScriptLogicalChain {
	private readonly _maximum_characters: number;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	/** Responsibilities: _classification binary node usage_. **/
	private logical_operator(operator_expression: ts.BinaryExpression): boolean {
		const kind = operator_expression.operatorToken.kind;
		if (kind === ts.SyntaxKind.AmpersandAmpersandToken) {
			return true;
		}
		if (kind === ts.SyntaxKind.BarBarToken) {
			return true;
		}
		return kind === ts.SyntaxKind.QuestionQuestionToken;
	}

	/** Responsibilities: _classification logical expression initialization_. **/
	private named_initializer(initializer_expression: ts.BinaryExpression): boolean {
		let parent = initializer_expression.parent;
		while (true) {
			const next_parent = this._typescript.expression_shape.parenthesized_expression(parent).visit(
				(parenthesized) => parenthesized.parent,
				() => parent,
			);
			if (next_parent === parent) {
				break;
			}
			parent = next_parent;
		}
		return this._typescript.member_declaration.variable_declaration(parent).visit(
			(declaration) => declaration.initializer === initializer_expression,
			() => false,
		);
	}

	/** Responsibilities: _classification logical expression nested_. **/
	private has_logical_parent(chain_expression: ts.BinaryExpression): boolean {
		let parent = chain_expression.parent;
		while (true) {
			const next_parent = this._typescript.expression_shape.parenthesized_expression(parent).visit(
				(parenthesized) => parenthesized.parent,
				() => parent,
			);
			if (next_parent === parent) {
				break;
			}
			parent = next_parent;
		}
		return this._typescript.expression_construction.binary_expression(parent).visit(
			(binary_expression) => this.logical_operator(binary_expression),
			() => false,
		);
	}

	/** Responsibilities: _classification concise arrow expression_. **/
	private expression_lambda(expression_candidate: ts.BinaryExpression): boolean {
		let parent = expression_candidate.parent;
		while (parent !== undefined) {
			const arrow_state = this._typescript.expression_construction.arrow_function(parent).visit(
				(arrow_function) => ({
					found: true,
					concise: this._typescript.statement.block(arrow_function.body).visit(
						() => false,
						() => true,
					),
				}),
				() => ({ found: false, concise: false }),
			);
			if (arrow_state.found) {
				return arrow_state.concise;
			}
			parent = parent.parent;
		}
		return false;
	}

	/** Responsibilities: _chain length policy_. **/
	public constructor(maximum_characters: number, typescript: TypeScriptModuleAdapterDependencies) {
		this._maximum_characters = maximum_characters;
		this._typescript = typescript;
	}
	/** Responsibilities: _public operation_. **/
	public logical_part_count(expression: ts.Expression): number {
		return this._typescript.expression_shape.parenthesized_expression(expression).visit(
			(parenthesized) => this.logical_part_count(parenthesized.expression),
			() =>
				this._typescript.expression_construction.binary_expression(expression).visit(
					(binary_expression) => {
						if (!this.logical_operator(binary_expression)) {
							return 1;
						}
						return this.logical_part_count(binary_expression.left) + this.logical_part_count(binary_expression.right);
					},
					() => 1,
				),
		);
	}

	/** Responsibilities: _long chain detection_. **/
	public long_chain(node: ts.Node): boolean {
		return this._typescript.expression_construction.binary_expression(node).visit(
			(binary_expression) => {
				if (!this.logical_operator(binary_expression)) {
					return false;
				}
				if (this.named_initializer(binary_expression) || this.has_logical_parent(binary_expression)) {
					return false;
				}
				const too_many_parts = this.logical_part_count(binary_expression) > 3;
				const too_long = binary_expression.getText().replace(/\s+/gu, "").length >= this._maximum_characters;
				const short_arrow = this.expression_lambda(binary_expression) && !too_many_parts;
				if (short_arrow) {
					return false;
				}
				return too_many_parts || too_long;
			},
			() => false,
		);
	}
}
