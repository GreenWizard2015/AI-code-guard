import ts from "typescript";
import type { TypeScriptAstLoopStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";

/** Responsibilities: _block statements_, _loop statements_. **/
export class TypeScriptAstLoopStatementAdapter implements TypeScriptAstLoopStatementAdapterProtocol {
	/** Responsibilities: _TypeScript block statements_. **/
	public is_block(node: ts.Node): node is ts.Block {
		return ts.isBlock(node);
	}

	/** Responsibilities: _TypeScript case blocks_. **/
	public is_case_block(node: ts.Node): node is ts.CaseBlock {
		return ts.isCaseBlock(node);
	}

	/** Responsibilities: _TypeScript for-in statements_. **/
	public is_for_in(node: ts.Node): node is ts.ForInStatement {
		return ts.isForInStatement(node);
	}

	/** Responsibilities: _TypeScript for-of statements_. **/
	public is_for_of(node: ts.Node): node is ts.ForOfStatement {
		return ts.isForOfStatement(node);
	}

	/** Responsibilities: _TypeScript for statements_. **/
	public is_for_statement(node: ts.Node): node is ts.ForStatement {
		return ts.isForStatement(node);
	}

	/** Responsibilities: _TypeScript iteration statements_. **/
	public is_iteration_statement(node: ts.Node, include_labeled: false): node is ts.IterationStatement {
		return ts.isIterationStatement(node, include_labeled);
	}

	/** Responsibilities: _TypeScript labeled statements_. **/
	public is_labeled_statement(node: ts.Node): node is ts.LabeledStatement {
		return ts.isLabeledStatement(node);
	}
}
