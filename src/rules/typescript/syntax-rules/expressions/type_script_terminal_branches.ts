import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptTerminalBranchesContract } from "src/typescript_analysis_protocols";
import ts from "typescript";

/** Responsibilities: _terminal statement analysis_, _early exit branch classification_. **/
export class TypeScriptTerminalBranches implements TypeScriptTerminalBranchesContract {
	private readonly _terminal_statement_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _terminal try classification_. **/
	private terminal_try(statement: ts.TryStatement): boolean {
		if (!this.terminal_statement(statement.tryBlock)) {
			return false;
		}
		if (statement.catchClause === undefined) {
			return true;
		}
		return this.terminal_statement(statement.catchClause.block);
	}

	/** Responsibilities: _terminal conditional classification_. **/
	private terminal_if(statement: ts.IfStatement): boolean {
		if (statement.elseStatement === undefined) {
			return false;
		}
		if (!this.terminal_statement(statement.thenStatement)) {
			return false;
		}
		return this.terminal_statement(statement.elseStatement);
	}

	/** Responsibilities: _terminal loop child_. **/
	private terminal_loop_child(child: ts.Statement): boolean {
		return this._typescript.statement.while_statement(child).visit(
			(loop) => loop.expression.kind === ts.SyntaxKind.TrueKeyword && this.terminal_statement(loop.statement),
			() =>
				this._typescript.statement.post_condition_loop(child).visit(
					(loop) => this.terminal_statement(loop.statement),
					() =>
						this._typescript.statement.for_statement(child).visit(
							(loop) => loop.condition === undefined && this.terminal_statement(loop.statement),
							() => false,
						),
				),
		);
	}

	/** Responsibilities: _terminal child classification_. **/
	private terminal_child(child: ts.Statement): boolean {
		if (this._terminal_statement_kinds.has(child.kind)) {
			return true;
		}
		return this._typescript.statement.if_statement(child).visit(
			(statement) => this.terminal_if(statement),
			() =>
				this.terminal_loop_child(child) ||
				this._typescript.statement.try_statement(child).visit(
					(statement) => this.terminal_try(statement),
					() => false,
				),
		);
	}

	/** Responsibilities: _terminal block classification_. **/
	private terminal_block(statement: ts.Block): boolean {
		if (statement.statements.length === 0) {
			return false;
		}
		const last_statement = statement.statements.at(-1);
		if (last_statement === undefined || !this.terminal_child(last_statement)) {
			return false;
		}
		for (const current of statement.statements.slice(0, -1)) {
			const falls_through = this._typescript.statement.if_statement(current).visit(
				(candidate) => candidate.elseStatement === undefined && this.terminal_statement(candidate.thenStatement),
				() => false,
			);
			if (!falls_through) {
				return false;
			}
		}
		return true;
	}

	/** Responsibilities: _terminal statement policy ownership_. **/
	public constructor(
		terminal_statement_kinds: ReadonlySet<ts.SyntaxKind>,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._terminal_statement_kinds = terminal_statement_kinds;
		this._typescript = typescript;
	}
	/** Responsibilities: _public operation_. **/
	public terminal_statement(statement: ts.Statement): boolean {
		return this._typescript.statement.block(statement).visit(
			(block) => this.terminal_block(block),
			() => false,
		);
	}

	/** Responsibilities: _early exit branch_. **/
	public early_exit(node: ts.IfStatement): boolean {
		if (node.elseStatement === undefined) {
			return false;
		}
		if (!this.terminal_statement(node.thenStatement)) {
			return false;
		}
		return this.terminal_statement(node.elseStatement);
	}
}
