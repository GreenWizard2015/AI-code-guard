import { EQUALITY_COMPARISON_OPERATOR_KINDS } from "src/parser/internals/constants";
import type { TypeScriptBooleanIdentityAnalysisContract } from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _boolean identity classification_, _identity return analysis_. **/
export class TypeScriptBooleanIdentityAnalysis implements TypeScriptBooleanIdentityAnalysisContract {
	private readonly _return_results: WeakMap<ts.IfStatement, boolean>;
	private readonly _repeated_branch_results: WeakMap<ts.IfStatement, boolean>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _single return statement shape_. **/
	private single_return_statement(branch_statement: ts.Statement): boolean {
		return this._typescript.statement.block(branch_statement).visit(
			(block) => {
				if (block.statements.length !== 1) {
					return false;
				}
				const returned_statement = block.statements.at(0);
				if (returned_statement === undefined) {
					return false;
				}
				return this._typescript.statement.return_statement(returned_statement).visit(
					() => true,
					() => false,
				);
			},
			() =>
				this._typescript.statement.return_statement(branch_statement).visit(
					() => true,
					() => false,
				),
		);
	}

	/** Responsibilities: _equality branch identifier lookup_. **/
	private comparison_identifier(expression: ts.Expression): string {
		return this._typescript.expression_construction.binary_expression(expression).visit(
			(binary) => {
				const is_equality_comparison = EQUALITY_COMPARISON_OPERATOR_KINDS.includes(binary.operatorToken.kind);
				if (!is_equality_comparison) {
					return "";
				}
				return this._typescript.syntax.identifier(binary.left).visit(
					(identifier) => identifier.text,
					() => "",
				);
			},
			() => "",
		);
	}

	/** Responsibilities: _else-if branch traversal_. **/
	private *else_if_branches(root_statement: ts.IfStatement): IterableIterator<ts.IfStatement> {
		let alternative = root_statement.elseStatement;
		while (alternative !== undefined) {
			const branch = this._typescript.statement.if_statement(alternative).visit(
				(if_statement) => if_statement,
				() => undefined,
			);
			if (branch === undefined) {
				return;
			}
			yield branch;
			alternative = branch.elseStatement;
		}
	}

	/** Responsibilities: _repeated comparison branch tail_. **/
	private repeated_comparison_tail(tail_root: ts.IfStatement, comparison_name: string): boolean {
		let found_repeat = false;
		for (const branch of this.else_if_branches(tail_root)) {
			const current_name = this.comparison_identifier(branch.expression);
			if (current_name.length === 0) {
				break;
			}
			if (current_name !== comparison_name) {
				return false;
			}
			found_repeat = true;
		}
		return found_repeat;
	}

	/** Responsibilities: _repeated identifier branch chain_. **/
	private repeated_branch_chain(initial_branch: ts.IfStatement): boolean {
		const comparison_name = this.comparison_identifier(initial_branch.expression);
		if (comparison_name.length === 0) {
			return false;
		}
		return this.repeated_comparison_tail(initial_branch, comparison_name);
	}

	/** Responsibilities: _boolean identity analysis initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._return_results = new WeakMap<ts.IfStatement, boolean>();
		this._repeated_branch_results = new WeakMap<ts.IfStatement, boolean>();
		this._typescript = typescript;
	}

	/** Responsibilities: _boolean identity expression classification_. **/
	public identity_expression(candidate_expression: ts.Expression): boolean {
		return this._typescript.expression_construction.binary_expression(candidate_expression).visit(
			(binary) => {
				if (!EQUALITY_COMPARISON_OPERATOR_KINDS.includes(binary.operatorToken.kind)) {
					return false;
				}
				const left_boolean =
					binary.left.kind === ts.SyntaxKind.TrueKeyword || binary.left.kind === ts.SyntaxKind.FalseKeyword;
				const right_boolean =
					binary.right.kind === ts.SyntaxKind.TrueKeyword || binary.right.kind === ts.SyntaxKind.FalseKeyword;
				return left_boolean !== right_boolean;
			},
			() => false,
		);
	}

	/** Responsibilities: _boolean identity return classification_. **/
	public identity_return(branch_node: ts.IfStatement): boolean {
		const cached = this._return_results.get(branch_node);
		if (cached !== undefined) {
			return cached;
		}
		if (branch_node.elseStatement !== undefined) {
			return false;
		}
		if (!this.single_return_statement(branch_node.thenStatement)) {
			return false;
		}
		const result = this.identity_expression(branch_node.expression);
		this._return_results.set(branch_node, result);
		return result;
	}

	/** Responsibilities: _repeated identifier branch analysis_. **/
	public repeated_branch(branch_node: ts.IfStatement): boolean {
		const cached = this._repeated_branch_results.get(branch_node);
		if (cached !== undefined) {
			return cached;
		}
		const result = this.repeated_branch_chain(branch_node);
		this._repeated_branch_results.set(branch_node, result);
		return result;
	}
}
