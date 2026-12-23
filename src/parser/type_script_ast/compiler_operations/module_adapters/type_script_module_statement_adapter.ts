import { TypeScriptModuleMatchResult } from "src/parser/type_script_ast/type_script_module_match_result";
import type {
	TypeScriptModuleMatchResultAdapterProtocol,
	TypeScriptModuleStatementAdapterProtocol,
} from "src/type_script_module_match_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _statement classification_, _control-flow classification_. **/
export class TypeScriptModuleStatementAdapter implements TypeScriptModuleStatementAdapterProtocol {
	/** Responsibilities: _continue statement classification_. **/
	public continue_statement(continue_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ContinueStatement> {
		if (ts.isContinueStatement(continue_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.ContinueStatement>([[true, continue_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ContinueStatement>({
			matched_values: new Map<boolean, ts.ContinueStatement>(),
		});
	}

	/** Responsibilities: _iteration statement classification_. **/
	public iteration_statement(
		iteration_node: ts.Node,
		include_labeled_statements: boolean,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.IterationStatement> {
		if (ts.isIterationStatement(iteration_node, include_labeled_statements)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.IterationStatement>([[true, iteration_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.IterationStatement>({
			matched_values: new Map<boolean, ts.IterationStatement>(),
		});
	}

	/** Responsibilities: _block statement classification_. **/
	public block(block_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.Block> {
		if (ts.isBlock(block_node)) {
			return new TypeScriptModuleMatchResult({ matched_values: new Map<boolean, ts.Block>([[true, block_node]]) });
		}
		return new TypeScriptModuleMatchResult<ts.Block>({ matched_values: new Map<boolean, ts.Block>() });
	}

	/** Responsibilities: _case clause classification_. **/
	public case_clause(case_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.CaseClause> {
		if (ts.isCaseClause(case_node)) {
			return new TypeScriptModuleMatchResult({ matched_values: new Map<boolean, ts.CaseClause>([[true, case_node]]) });
		}
		return new TypeScriptModuleMatchResult<ts.CaseClause>({ matched_values: new Map<boolean, ts.CaseClause>() });
	}

	/** Responsibilities: _catch clause classification_. **/
	public catch_clause(catch_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.CatchClause> {
		if (ts.isCatchClause(catch_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.CatchClause>([[true, catch_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.CatchClause>({ matched_values: new Map<boolean, ts.CatchClause>() });
	}

	/** Responsibilities: _default clause classification_. **/
	public default_clause(default_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.DefaultClause> {
		if (ts.isDefaultClause(default_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.DefaultClause>([[true, default_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.DefaultClause>({ matched_values: new Map<boolean, ts.DefaultClause>() });
	}

	/** Responsibilities: _post-test loop classification_. **/
	public post_condition_loop(loop_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.DoStatement> {
		if (ts.isDoStatement(loop_node)) {
			return new TypeScriptModuleMatchResult({ matched_values: new Map<boolean, ts.DoStatement>([[true, loop_node]]) });
		}
		return new TypeScriptModuleMatchResult<ts.DoStatement>({ matched_values: new Map<boolean, ts.DoStatement>() });
	}

	/** Responsibilities: _for loop classification_. **/
	public for_statement(for_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ForStatement> {
		if (ts.isForStatement(for_node)) {
			return new TypeScriptModuleMatchResult({ matched_values: new Map<boolean, ts.ForStatement>([[true, for_node]]) });
		}
		return new TypeScriptModuleMatchResult<ts.ForStatement>({ matched_values: new Map<boolean, ts.ForStatement>() });
	}

	/** Responsibilities: _conditional branch structure_. **/
	public if_statement(if_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.IfStatement> {
		if (ts.isIfStatement(if_node)) {
			return new TypeScriptModuleMatchResult({ matched_values: new Map<boolean, ts.IfStatement>([[true, if_node]]) });
		}
		return new TypeScriptModuleMatchResult<ts.IfStatement>({ matched_values: new Map<boolean, ts.IfStatement>() });
	}

	/** Responsibilities: _module block classification_. **/
	public module_block(module_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ModuleBlock> {
		if (ts.isModuleBlock(module_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.ModuleBlock>([[true, module_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ModuleBlock>({ matched_values: new Map<boolean, ts.ModuleBlock>() });
	}

	/** Responsibilities: _return statement classification_. **/
	public return_statement(return_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ReturnStatement> {
		if (ts.isReturnStatement(return_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.ReturnStatement>([[true, return_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ReturnStatement>({
			matched_values: new Map<boolean, ts.ReturnStatement>(),
		});
	}

	/** Responsibilities: _switch statement classification_. **/
	public switch_statement(switch_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.SwitchStatement> {
		if (ts.isSwitchStatement(switch_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.SwitchStatement>([[true, switch_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.SwitchStatement>({
			matched_values: new Map<boolean, ts.SwitchStatement>(),
		});
	}

	/** Responsibilities: _try statement classification_. **/
	public try_statement(try_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TryStatement> {
		if (ts.isTryStatement(try_node)) {
			return new TypeScriptModuleMatchResult({ matched_values: new Map<boolean, ts.TryStatement>([[true, try_node]]) });
		}
		return new TypeScriptModuleMatchResult<ts.TryStatement>({ matched_values: new Map<boolean, ts.TryStatement>() });
	}

	/** Responsibilities: _while loop classification_. **/
	public while_statement(while_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.WhileStatement> {
		if (ts.isWhileStatement(while_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.WhileStatement>([[true, while_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.WhileStatement>({
			matched_values: new Map<boolean, ts.WhileStatement>(),
		});
	}
}
