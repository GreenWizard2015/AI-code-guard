import type ts from "typescript";

/** Responsibilities: _missing callback state handling_. **/
export type CallableCallbackValueMissing<Result> = () => Result;

/** Responsibilities: _found callback state handling_. **/
export type CallableCallbackValueFound<Value, Result> = (value: Value) => Result;

/** Responsibilities: _callback value transformation_. **/
export type CallableCallbackValueMap<Value, Next> = (value: Value) => Next;

/** Responsibilities: _callback value chaining_. **/
export type CallableCallbackValueFlatMap<Value, Next> = (value: Value) => CallbackValueStateContract<Next>;

/** Responsibilities: _callback value state access_, _callback value composition_. **/
export interface CallbackValueStateContract<Value> {
	visit<Result>(
		missing: CallableCallbackValueMissing<Result>,
		found: CallableCallbackValueFound<Value, Result>,
	): Result;
	map<Next>(transform: CallableCallbackValueMap<Value, Next>): CallbackValueStateContract<Next>;
	flat_map<Next>(transform: CallableCallbackValueFlatMap<Value, Next>): CallbackValueStateContract<Next>;
}

export type CallbackExpressionValueState = CallbackValueStateContract<ts.Expression>;

/** Responsibilities: _callback property reference query_. **/
export type TestCallbackPropertyQuery = {
	readonly owner: string;
	readonly property_name: string;
	readonly expression: ts.Expression;
};

/** Responsibilities: _callback assignment search state_. **/
export type TestCallbackAssignmentSearchState = {
	latest_position: number;
	latest_value: CallbackExpressionValueState;
	candidate_count: number;
};

export type TypeScriptTestCallbackAssignmentsOptions = {
	readonly source_file: ts.SourceFile;
	readonly name: string;
	readonly declaration: ts.VariableDeclaration;
	readonly location: ts.Node;
	readonly starting_scope: ts.Node;
	readonly missing_value: CallableCallbackValueMissing<CallbackExpressionValueState>;
};
