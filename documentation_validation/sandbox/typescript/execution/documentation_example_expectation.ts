import {
	DOCUMENTATION_ASSERTION_OPERATIONS,
	DOCUMENTATION_ASSERTION_VALIDATION_ERRORS,
} from "documentation_validation/constants";
import type {
	DocumentationAssertAdapterProtocol,
	DocumentationExampleAssertionMatcherContract,
	DocumentationExampleConsoleSpyContract,
} from "documentation_validation/protocols";
import type { CallableDocumentationTestCallback } from "documentation_validation/types";

/** Responsibilities: _value assertion matchers_, _exception assertion matchers_. **/
export class DocumentationExampleExpectation<T> implements DocumentationExampleAssertionMatcherContract<T> {
	private readonly _actual: T;
	private readonly _assertions: DocumentationAssertAdapterProtocol;

	/** Responsibilities: _assertion subject ownership_. **/
	public constructor(actual: T, assertions: DocumentationAssertAdapterProtocol) {
		this._actual = actual;
		this._assertions = assertions;
	}

	/** Responsibilities: _assertion subject access_. **/
	public actual_value(): T {
		return this._actual;
	}

	/** Responsibilities: _assertion adapter access_. **/
	public assertion_adapter(): DocumentationAssertAdapterProtocol {
		return this._assertions;
	}

	/** Responsibilities: _identity comparison_. **/
	public to_be(expected: T): void {
		this._assertions.compare({
			operation: DOCUMENTATION_ASSERTION_OPERATIONS.STRICT_EQUAL,
			actual: this._actual,
			expected,
			message: "Documentation test failed: toBe",
		});
	}

	/** Responsibilities: _structural comparison_. **/
	public to_equal(expected: T): void {
		this._assertions.compare({
			operation: DOCUMENTATION_ASSERTION_OPERATIONS.DEEP_STRICT_EQUAL,
			actual: this._actual,
			expected,
			message: "Documentation test failed: toEqual",
		});
	}

	/** Responsibilities: _defined value check_. **/
	public to_be_defined(): void {
		this._assertions.compare({
			operation: DOCUMENTATION_ASSERTION_OPERATIONS.NOT_STRICT_EQUAL,
			actual: this._actual,
			expected: undefined,
			message: "Documentation test failed: toBeDefined",
		});
	}

	/** Responsibilities: _mock call assertion_. **/
	public assert_called(
		this: DocumentationExampleAssertionMatcherContract<DocumentationExampleConsoleSpyContract>,
	): void {
		const spy = this.actual_value();
		if (typeof spy !== "object" || spy === null) {
			throw new TypeError(DOCUMENTATION_ASSERTION_VALIDATION_ERRORS.CONSOLE_SPY);
		}
		const was_called = spy.called();
		const call_count = spy.call_count();
		const message = `Documentation test failed: toHaveBeenCalled (calls: ${call_count})`;
		this.assertion_adapter().ok(was_called, message);
	}

	/** Responsibilities: _synchronous exception check_. **/
	public to_throw(
		this: DocumentationExampleAssertionMatcherContract<CallableDocumentationTestCallback>,
		expected = "",
	): void {
		const callback = this.actual_value();
		const expected_error = new RegExp(expected);
		const failure_message = "Documentation test failed: toThrow";
		this.assertion_adapter().throws(callback, expected_error, failure_message);
	}
}
