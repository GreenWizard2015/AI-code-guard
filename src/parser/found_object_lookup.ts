import type {
	CallableObjectLookupFlatMap,
	CallableObjectLookupFound,
	CallableObjectLookupMap,
	CallableObjectLookupMissing,
	CallableObjectLookupUninitialized,
	ObjectLookupContract,
	ObjectLookupKind,
} from "src/parser/types";
import type ts from "typescript";

/** Responsibilities: _expression lookup values_, _lookup result composition_. **/
export class FoundObjectLookup<Value = ts.Expression> implements ObjectLookupContract<Value> {
	private readonly _value: Value;

	/** Responsibilities: _lookup state initialization_. **/
	public constructor(value: Value) {
		this._value = value;
	}

	/** Responsibilities: _lookup result classification_. **/
	public kind(): ObjectLookupKind {
		return "found";
	}

	/** Responsibilities: _lookup outcome selection_. **/
	public visit<Result>(
		__: CallableObjectLookupMissing<Result>,
		found: CallableObjectLookupFound<Value, Result>,
		___: CallableObjectLookupUninitialized<Result>,
	): Result {
		return found(this._value);
	}

	/** Responsibilities: _lookup value transformation_. **/
	public map<Next>(transform: CallableObjectLookupMap<Value, Next>): ObjectLookupContract<Next> {
		return new FoundObjectLookup<Next>(transform(this._value));
	}

	/** Responsibilities: _lookup result composition_. **/
	public flat_map<Next>(transform: CallableObjectLookupFlatMap<Value, Next>): ObjectLookupContract<Next> {
		return transform(this._value);
	}
}
