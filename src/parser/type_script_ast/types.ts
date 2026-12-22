/** Responsibilities: _module match state values_. **/
export type TypeScriptModuleMatchState<Value> = {
	readonly matched_values: ReadonlyMap<boolean, Value>;
};
