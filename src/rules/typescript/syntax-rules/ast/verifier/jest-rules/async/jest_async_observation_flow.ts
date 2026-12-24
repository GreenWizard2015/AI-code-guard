import type { JestAsyncAdapters } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/async/types";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptAstControlStatementAdapterProtocol,
	TypeScriptAstLoopStatementAdapterProtocol,
} from "src/type_script_ast_statement_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _asynchronous observation flow_, _control-flow gaps_. **/
export class JestAsyncObservationFlow {
	private readonly _body: ts.Block;
	private readonly _callback: ts.FunctionLikeDeclaration;
	private readonly _declaration_index: number;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	private readonly _statement_control: TypeScriptAstControlStatementAdapterProtocol;
	private readonly _statement_loops: TypeScriptAstLoopStatementAdapterProtocol;

	/** Responsibilities: _conditional statement classification_. **/
	private conditional_statement(conditional_candidate: ts.Statement): boolean {
		if (this._statement_control.is_if_statement(conditional_candidate)) {
			return true;
		}
		if (this._statement_control.is_switch_statement(conditional_candidate)) {
			return true;
		}
		if (this._statement_loops.is_iteration_statement(conditional_candidate, false)) {
			return true;
		}
		return this._statement_control.is_try_statement(conditional_candidate);
	}

	/** Responsibilities: _conditional expression classification_. **/
	private conditional_expression(expression_candidate: ts.Node): boolean {
		if (this._expression_wrappers.is_conditional_expression(expression_candidate)) {
			return true;
		}
		if (this._statement_control.is_catch_clause(expression_candidate)) {
			return true;
		}
		if (!this._expression_shape.is_binary_expression(expression_candidate)) {
			return false;
		}
		const operator = expression_candidate.operatorToken.getText();
		if (operator === "&&") {
			return true;
		}
		if (operator === "||") {
			return true;
		}
		return operator === "??";
	}

	/** Responsibilities: _conditional node classification_. **/
	private conditional_node(flow_node: ts.Node): boolean {
		if (this._statement_control.is_if_statement(flow_node)) {
			return true;
		}
		if (this._statement_control.is_switch_statement(flow_node)) {
			return true;
		}
		if (this._statement_loops.is_iteration_statement(flow_node, false)) {
			return true;
		}
		return this.conditional_expression(flow_node);
	}

	/** Responsibilities: _intervening control-flow classification_. **/
	private statement_blocks_observation(gap_candidate: ts.Statement): boolean {
		if (this.conditional_statement(gap_candidate)) {
			return true;
		}
		if (this._statement_control.is_return_statement(gap_candidate)) {
			return true;
		}
		return this._statement_control.is_throw_statement(gap_candidate);
	}

	/** Responsibilities: _callback body statement location_. **/
	private callback_body_statement(observation: ts.Node): ts.Node {
		let statement = observation;
		while (statement.parent !== this._body) {
			const parent = statement.parent;
			if (parent === undefined || this._callables.is_function_like(parent)) {
				return this._body;
			}
			statement = parent;
		}
		return statement;
	}

	/** Responsibilities: _control-flow gap validation_. **/
	private prior_flow_preserved(observation_index: number): boolean {
		for (const statement of this._body.statements.slice(this._declaration_index + 1, observation_index)) {
			if (this.statement_blocks_observation(statement)) {
				return false;
			}
		}
		return true;
	}

	/** Responsibilities: _conditional await path traversal_. **/
	private conditional_await_path(await_expression: ts.Node, containing_statement: ts.Statement): boolean {
		let current = await_expression;
		while (current !== containing_statement) {
			if (this.conditional_node(current)) {
				return true;
			}
			if (this.is_nested_callable(current)) {
				return true;
			}
			const parent = current.parent;
			if (parent === undefined) {
				return false;
			}
			current = parent;
		}
		return false;
	}

	/** Responsibilities: _nested callable boundary detection_. **/
	private is_nested_callable(node: ts.Node): boolean {
		if (!this._callables.is_function_like(node)) {
			return false;
		}
		return node !== this._callback;
	}

	/** Responsibilities: _asynchronous observation flow setup_. **/
	public constructor(
		body: ts.Block,
		callback: ts.FunctionLikeDeclaration,
		declaration_index: number,
		adapters: JestAsyncAdapters,
	) {
		this._body = body;
		this._callback = callback;
		this._declaration_index = declaration_index;
		this._callables = adapters.declarations.callables;
		this._expression_shape = adapters.expressions.shape;
		this._expression_wrappers = adapters.expressions.wrappers;
		this._statement_control = adapters.statements.control;
		this._statement_loops = adapters.statements.loops;
	}

	/** Responsibilities: _await observation classification_. **/
	public awaited(await_node: ts.Node): boolean {
		const parent = await_node.parent;
		if (!this._expression_wrappers.is_await_expression(parent)) {
			return false;
		}
		return parent.expression === await_node;
	}

	/** Responsibilities: _return observation classification_. **/
	public returned(return_node: ts.Node): boolean {
		const parent = return_node.parent;
		if (!this._statement_control.is_return_statement(parent)) {
			return false;
		}
		return parent.expression === return_node;
	}

	/** Responsibilities: _observation statement location_. **/
	public statement_index(observation: ts.Node, returned: boolean): number {
		const statement = this.callback_body_statement(observation);
		if (!this._statement_control.is_statement(statement)) {
			return -1;
		}
		if (returned && !this._statement_control.is_return_statement(statement)) {
			return -1;
		}
		const observation_index = this._body.statements.indexOf(statement);
		if (observation_index <= this._declaration_index) {
			return -1;
		}
		if (!this.prior_flow_preserved(observation_index)) {
			return -1;
		}
		return observation_index;
	}

	/** Responsibilities: _conditional await classification_. **/
	public conditional_await(await_expression: ts.Node, containing_statement: ts.Statement): boolean {
		if (this.conditional_statement(containing_statement)) {
			return true;
		}
		return this.conditional_await_path(await_expression, containing_statement);
	}
}
