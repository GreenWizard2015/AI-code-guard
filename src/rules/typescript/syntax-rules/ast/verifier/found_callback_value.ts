import type {
	CallableCallbackValueFlatMap,
	CallableCallbackValueFound,
	CallableCallbackValueMap,
	CallableCallbackValueMissing,
	CallbackValueStateContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/type_script_test_callback_types";
import type { ProcessAnalysisResultContract } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";

/** Responsibilities: _callback value state_, _callback value composition_. **/
export class FoundCallbackValue<Value = never>
	implements CallbackValueStateContract<Value>, ProcessAnalysisResultContract<Value>
{
	private readonly _values: Value[];

	/** Responsibilities: _callback value initialization_. **/
	public constructor(...values: Value[]) {
		if (values.length > 1) {
			throw new Error("Callback value state accepts at most one value");
		}
		this._values = values;
	}

	/** Responsibilities: _callback state dispatch_. **/
	public visit<Result>(
		__: CallableCallbackValueMissing<Result>,
		found: CallableCallbackValueFound<Value, Result>,
	): Result {
		const value = this._values.values().next();
		if (value.done) {
			return __();
		}
		return found(value.value);
	}

	/** Responsibilities: _callback value mapping_. **/
	public map<Next>(transform: CallableCallbackValueMap<Value, Next>): CallbackValueStateContract<Next> {
		return this.visit(
			() => new FoundCallbackValue<Next>(),
			(value) => new FoundCallbackValue<Next>(transform(value)),
		);
	}

	/** Responsibilities: _callback value chaining_. **/
	public flat_map<Next>(transform: CallableCallbackValueFlatMap<Value, Next>): CallbackValueStateContract<Next> {
		return this.visit(
			() => new FoundCallbackValue<Next>(),
			(value) => transform(value),
		);
	}
}
