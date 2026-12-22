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

/** Responsibilities: _missing lookup context_, _missing lookup visitor dispatch_. **/
export class MissingObjectLookup<Value = ts.Expression> implements ObjectLookupContract<Value> {
	private readonly _context: ts.Node;

	/** Responsibilities: _missing lookup initialization_. **/
	public constructor(context: ts.Node) {
		this._context = context;
	}

	/** Responsibilities: _missing lookup classification_. **/
	public kind(): ObjectLookupKind {
		return "missing";
	}

	/** Responsibilities: _missing lookup visitor dispatch_. **/
	public visit<Result>(
		missing: CallableObjectLookupMissing<Result>,
		__: CallableObjectLookupFound<Value, Result>,
		___: CallableObjectLookupUninitialized<Result>,
	): Result {
		return missing(this._context);
	}

	/** Responsibilities: _missing lookup mapping_. **/
	public map<Next>(__: CallableObjectLookupMap<Value, Next>): ObjectLookupContract<Next> {
		return new MissingObjectLookup<Next>(this._context);
	}

	/** Responsibilities: _missing lookup chaining_. **/
	public flat_map<Next>(__: CallableObjectLookupFlatMap<Value, Next>): ObjectLookupContract<Next> {
		return new MissingObjectLookup<Next>(this._context);
	}
}
