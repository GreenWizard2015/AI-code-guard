import checks from "node:assert/strict";
import { DOCUMENTATION_ASSERTION_OPERATIONS } from "documentation_validation/constants";
import type { DocumentationAssertAdapterProtocol } from "documentation_validation/protocols";
import type { DocumentationAssertionComparisonRequest } from "documentation_validation/sandbox/types";
import type { CallableDocumentationTestCallback } from "documentation_validation/types";

/** Responsibilities: _strict value assertions_, _matcher input validation_. **/
export class DocumentationAssertAdapter implements DocumentationAssertAdapterProtocol {
	/** Responsibilities: _strict value comparison_. **/
	public compare<TActual, TExpected>(request: DocumentationAssertionComparisonRequest<TActual, TExpected>): void {
		if (request.operation === DOCUMENTATION_ASSERTION_OPERATIONS.STRICT_EQUAL) {
			checks.strictEqual(request.actual, request.expected, request.message);
			return;
		}
		if (request.operation === DOCUMENTATION_ASSERTION_OPERATIONS.DEEP_STRICT_EQUAL) {
			checks.deepStrictEqual(request.actual, request.expected, request.message);
			return;
		}
		checks.notStrictEqual(request.actual, request.expected, request.message);
	}

	/** Responsibilities: _truth assertion_. **/
	public ok<T>(value: T, message: string): void {
		checks.ok(value, message);
	}

	/** Responsibilities: _callback assertion_. **/
	public throws(candidate: CallableDocumentationTestCallback, expected: RegExp, message: string): void {
		checks.throws(candidate, expected, message);
	}
}
