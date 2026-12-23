import type {
	FakeObjectReturnExpressionStep,
	TypeScriptCallableDeclarationAdapters,
} from "src/linting/test-support/types";
import { FakeObjectReturnExpressionStepState } from "src/linting/test-support/types";
import type { TypeScriptAstExpressionWrapperAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstControlStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _callable object return ownership_, _wrapped return expressions_. **/
export class FakeObjectCallableReturnAnalysis {
	private readonly _declarations: TypeScriptCallableDeclarationAdapters;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	private readonly _control_statements: TypeScriptAstControlStatementAdapterProtocol;

	/** Responsibilities: _callable return owner lookup_. **/
	private callable_returns_local(node: ts.Node): boolean {
		let owner = node;
		while (true) {
			if (this._declarations.callables.is_function_like(owner)) {
				return this._declarations.callables.executable_function_like(owner).evaluate(
					() => false,
					() => true,
				);
			}
			if (this._declarations.named.is_source_file(owner) || owner.parent === undefined) {
				return false;
			}
			owner = owner.parent;
		}
	}

	/** Responsibilities: _transparent wrapper membership_. **/
	private transparent_wrapper_contains(parent: ts.Node, expression: ts.Node): boolean {
		if (this._expression_wrappers.is_parenthesized_expression(parent)) {
			return parent.expression === expression;
		}
		if (this._expression_wrappers.is_as_expression(parent)) {
			return parent.expression === expression;
		}
		if (this._expression_wrappers.is_type_assertion(parent)) {
			return parent.expression === expression;
		}
		if (this._expression_wrappers.is_non_null(parent)) {
			return parent.expression === expression;
		}
		if (this._expression_wrappers.is_satisfies_expression(parent)) {
			return parent.expression === expression;
		}
		return false;
	}

	/** Responsibilities: _return ownership step_. **/
	private returned_callable_step(
		return_candidate: ts.Node,
		return_statement: ts.ReturnStatement,
	): FakeObjectReturnExpressionStep {
		if (return_statement.expression !== return_candidate) {
			return { parent: return_statement, state: FakeObjectReturnExpressionStepState.Invalid };
		}
		if (this.callable_returns_local(return_statement)) {
			return { parent: return_statement, state: FakeObjectReturnExpressionStepState.Complete };
		}
		return { parent: return_statement, state: FakeObjectReturnExpressionStepState.Invalid };
	}

	/** Responsibilities: _return owner classification_. **/
	private return_owner_step(return_candidate: ts.Node): FakeObjectReturnExpressionStep {
		const parent = return_candidate.parent;
		if (parent === undefined) {
			return { parent: return_candidate, state: FakeObjectReturnExpressionStepState.Invalid };
		}
		if (this._control_statements.is_return_statement(parent)) {
			return this.returned_callable_step(return_candidate, parent);
		}
		if (this._declarations.callables.is_function_like(parent)) {
			return { parent, state: FakeObjectReturnExpressionStepState.Invalid };
		}
		return { parent, state: FakeObjectReturnExpressionStepState.NotApplicable };
	}

	/** Responsibilities: _expression parent step_. **/
	private expression_parent_step(expression_candidate: ts.Node): FakeObjectReturnExpressionStep {
		const branch_step = this.conditional_branch_step(expression_candidate);
		if (branch_step.state !== FakeObjectReturnExpressionStepState.NotApplicable) {
			return branch_step;
		}
		return this.transparent_wrapper_step(expression_candidate);
	}

	/** Responsibilities: _analysis dependencies_. **/
	public constructor(
		declarations: TypeScriptCallableDeclarationAdapters,
		expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol,
		control_statements: TypeScriptAstControlStatementAdapterProtocol,
	) {
		this._declarations = declarations;
		this._expression_wrappers = expression_wrappers;
		this._control_statements = control_statements;
	}

	/** Responsibilities: _conditional branch step_. **/
	public conditional_branch_step(branch_expression: ts.Node): FakeObjectReturnExpressionStep {
		const parent = branch_expression.parent;
		if (parent === undefined) {
			return { parent: branch_expression, state: FakeObjectReturnExpressionStepState.Invalid };
		}
		if (!this._expression_wrappers.is_conditional_expression(parent)) {
			return { parent, state: FakeObjectReturnExpressionStepState.NotApplicable };
		}
		const is_branch = parent.whenTrue === branch_expression || parent.whenFalse === branch_expression;
		if (!is_branch) {
			return { parent, state: FakeObjectReturnExpressionStepState.Invalid };
		}
		return { parent, state: FakeObjectReturnExpressionStepState.Advance };
	}

	/** Responsibilities: _transparent wrapper step_. **/
	public transparent_wrapper_step(wrapped_expression: ts.Node): FakeObjectReturnExpressionStep {
		const parent = wrapped_expression.parent;
		if (parent === undefined) {
			return { parent: wrapped_expression, state: FakeObjectReturnExpressionStepState.Invalid };
		}
		const wrapper_contains_expression = this.transparent_wrapper_contains(parent, wrapped_expression);
		if (wrapper_contains_expression) {
			return { parent, state: FakeObjectReturnExpressionStepState.Advance };
		}
		return { parent, state: FakeObjectReturnExpressionStepState.NotApplicable };
	}

	/** Responsibilities: _callable object return analysis_. **/
	public callable_return_analysis(object_literal: ts.ObjectLiteralExpression): boolean {
		let current: ts.Node = object_literal;
		while (true) {
			const owner_step = this.return_owner_step(current);
			if (owner_step.state !== FakeObjectReturnExpressionStepState.NotApplicable) {
				return owner_step.state === FakeObjectReturnExpressionStepState.Complete;
			}
			const expression_step = this.expression_parent_step(current);
			if (expression_step.state !== FakeObjectReturnExpressionStepState.Advance) {
				return false;
			}
			current = expression_step.parent;
		}
	}
}
