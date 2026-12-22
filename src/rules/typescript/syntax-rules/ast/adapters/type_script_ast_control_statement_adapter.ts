import ts from "typescript";
import type { TypeScriptAstControlStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";

/** Responsibilities: _branch statements_, _control statements_. **/
export class TypeScriptAstControlStatementAdapter implements TypeScriptAstControlStatementAdapterProtocol {
	/** Responsibilities: _TypeScript catch clauses_. **/
	public is_catch_clause(node: ts.Node): node is ts.CatchClause {
		return ts.isCatchClause(node);
	}

	/** Responsibilities: _TypeScript expression statements_. **/
	public is_expression_statement(node: ts.Node): node is ts.ExpressionStatement {
		return ts.isExpressionStatement(node);
	}

	/** Responsibilities: _conditional statement recognition_. **/
	public is_if_statement(node: ts.Node): node is ts.IfStatement {
		return ts.isIfStatement(node);
	}

	/** Responsibilities: _TypeScript return statements_. **/
	public is_return_statement(node: ts.Node): node is ts.ReturnStatement {
		return ts.isReturnStatement(node);
	}

	/** Responsibilities: _TypeScript statements_. **/
	public is_statement(node: ts.Node): node is ts.Statement {
		return ts.isStatement(node);
	}

	/** Responsibilities: _TypeScript switch statements_. **/
	public is_switch_statement(node: ts.Node): node is ts.SwitchStatement {
		return ts.isSwitchStatement(node);
	}

	/** Responsibilities: _TypeScript throw statements_. **/
	public is_throw_statement(node: ts.Node): node is ts.ThrowStatement {
		return ts.isThrowStatement(node);
	}

	/** Responsibilities: _TypeScript try statements_. **/
	public is_try_statement(node: ts.Node): node is ts.TryStatement {
		return ts.isTryStatement(node);
	}
}
