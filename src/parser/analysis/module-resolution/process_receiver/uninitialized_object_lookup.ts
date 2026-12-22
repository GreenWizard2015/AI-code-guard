import { OBJECT_LOOKUP_UNINITIALIZED } from "src/constants";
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

/** Responsibilities: _uninitialized declaration context_, _uninitialized lookup visitor dispatch_. **/
export class UninitializedObjectLookup<Value = ts.Expression> implements ObjectLookupContract<Value> {
	private readonly _declaration: ts.VariableDeclaration;

	/** Responsibilities: _uninitialized lookup initialization_. **/
	public constructor(declaration: ts.VariableDeclaration) {
		this._declaration = declaration;
	}

	/** Responsibilities: _uninitialized lookup classification_. **/
	public kind(): ObjectLookupKind {
		return OBJECT_LOOKUP_UNINITIALIZED;
	}

	/** Responsibilities: _uninitialized lookup visitor dispatch_. **/
	public visit<Result>(
		__: CallableObjectLookupMissing<Result>,
		___: CallableObjectLookupFound<Value, Result>,
		uninitialized: CallableObjectLookupUninitialized<Result>,
	): Result {
		return uninitialized(this._declaration);
	}

	/** Responsibilities: _uninitialized lookup mapping_. **/
	public map<Next>(__: CallableObjectLookupMap<Value, Next>): ObjectLookupContract<Next> {
		return new UninitializedObjectLookup<Next>(this._declaration);
	}

	/** Responsibilities: _uninitialized lookup chaining_. **/
	public flat_map<Next>(__: CallableObjectLookupFlatMap<Value, Next>): ObjectLookupContract<Next> {
		return new UninitializedObjectLookup<Next>(this._declaration);
	}
}
