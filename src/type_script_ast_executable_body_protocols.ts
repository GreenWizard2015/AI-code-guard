import type ts from "typescript";

export type CallableMissingExecutableFunctionBody<T> = () => T;
export type CallableFoundExecutableFunctionBody<T> = (
	declaration: ts.FunctionLikeDeclaration,
	body: ts.ConciseBody,
) => T;

/** Responsibilities: _function declaration body lookup request_. **/
export type FunctionDeclarationBodyStateRequest = {
	readonly function_candidate: ts.Node;
};

/** Responsibilities: _class member body lookup request_. **/
export type MemberDeclarationBodyStateRequest = {
	readonly member_candidate: ts.Node;
};

/** Responsibilities: _executable function-body state_. **/
export interface ExecutableFunctionBodyStateContract {
	present(): boolean;
	candidate_node(): ts.Node;
	matches_body(candidate: ts.ConciseBody): boolean;
	evaluate<T>(
		missing: CallableMissingExecutableFunctionBody<T>,
		found: CallableFoundExecutableFunctionBody<T>,
	): T;
}
