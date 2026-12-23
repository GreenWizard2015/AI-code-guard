import type { TypeScriptModuleMatchState } from "src/parser/type_script_ast/types";
import type {
	CallableTypeScriptMatchHandler,
	CallableTypeScriptUnmatchedHandler,
	TypeScriptModuleMatchResultAdapterProtocol,
} from "src/type_script_module_match_adapter_protocols";

/** Responsibilities: _module match state_, _result visitor dispatch_. **/
export class TypeScriptModuleMatchResult<Value> implements TypeScriptModuleMatchResultAdapterProtocol<Value> {
	private readonly _state: TypeScriptModuleMatchState<Value>;

	/** Responsibilities: _module match state initialization_. **/
	public constructor(state: TypeScriptModuleMatchState<Value>) {
		this._state = state;
	}

	/** Responsibilities: _matched visitor dispatch_. **/
	public visit<Result>(
		matched: CallableTypeScriptMatchHandler<Value, Result>,
		unmatched: CallableTypeScriptUnmatchedHandler<Result>,
	): Result {
		for (const value of this._state.matched_values.values()) {
			return matched(value);
		}
		return unmatched();
	}
}
