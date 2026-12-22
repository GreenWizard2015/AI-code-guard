import type ts from "typescript";

/** Responsibilities: _loop statement guards_. **/
export interface TypeScriptAstLoopStatementAdapterProtocol {
	is_block(node: ts.Node): node is ts.Block;
	is_case_block(node: ts.Node): node is ts.CaseBlock;
	is_for_in(node: ts.Node): node is ts.ForInStatement;
	is_for_of(node: ts.Node): node is ts.ForOfStatement;
	is_for_statement(node: ts.Node): node is ts.ForStatement;
	is_iteration_statement(node: ts.Node, look_in_labeled_statements: false): node is ts.IterationStatement;
	is_labeled_statement(node: ts.Node): node is ts.LabeledStatement;
}

/** Responsibilities: _control statement guards_. **/
export interface TypeScriptAstControlStatementAdapterProtocol {
	is_catch_clause(node: ts.Node): node is ts.CatchClause;
	is_expression_statement(node: ts.Node): node is ts.ExpressionStatement;
	is_if_statement(node: ts.Node): node is ts.IfStatement;
	is_return_statement(node: ts.Node): node is ts.ReturnStatement;
	is_statement(node: ts.Node): node is ts.Statement;
	is_switch_statement(node: ts.Node): node is ts.SwitchStatement;
	is_throw_statement(node: ts.Node): node is ts.ThrowStatement;
	is_try_statement(node: ts.Node): node is ts.TryStatement;
}
