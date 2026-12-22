import type ts from "typescript";

/** Responsibilities: _caught error alias references_. **/
export interface CatchErrorAliasesContract {
	references(expression: ts.Expression): boolean;
}

/** Responsibilities: _catch error preservation operations_. **/
export interface CatchErrorPreservationContract {
	matches_error_guard(condition: ts.Expression): boolean;
	preserves_statement(statement: ts.Statement): boolean;
}

export type CatchBranchSelection = {
	readonly conditional: ts.IfStatement;
	readonly preserve_when_true: boolean;
};

export type CatchCallGuardRequest = {
	readonly branch: CatchBranchSelection;
	readonly guard_call: ts.CallExpression;
};

export type CatchGuardRequest = {
	readonly branch: CatchBranchSelection;
	readonly condition: ts.Expression;
};
