import { createContext, runInContext } from "node:vm";
import {
	DOCUMENTATION_EXAMPLE_TIMEOUT_MS,
	TYPESCRIPT_TEST_CALLBACKS_KEY,
	TYPESCRIPT_TEST_CALLBACK_NAMES_KEY,
} from "documentation_validation/constants";
import type { DocumentationTestResult } from "documentation_validation/types";
import type {
	TypeScriptExampleVmAdapterProtocol,
	TypeScriptExampleVmScriptExecutionRequest,
} from "documentation_validation/sandbox/types";
import type { Context } from "node:vm";

/** Responsibilities: _VM module script execution_, _timeout failure reporting_, _test callback execution_. **/
export class TypeScriptExampleVmAdapter implements TypeScriptExampleVmAdapterProtocol {
	/** Responsibilities: _VM context_. **/
	public context(): Context {
		return createContext(
			{},
			{
				codeGeneration: { strings: false, wasm: false },
				microtaskMode: "afterEvaluate",
			},
		);
	}

	/** Responsibilities: _module script execution error_. **/
	public module_execution_error(request: TypeScriptExampleVmScriptExecutionRequest): string {
		try {
			const result = runInContext(request.script, request.context, request.options);
			if (typeof result === "string") {
				return result;
			}
			return "";
		} catch (error) {
			const error_message = String(error);
			if (error_message.includes("Script execution timed out")) {
				return error_message;
			}
			throw error;
		}
	}

	/** Responsibilities: _test callback execution_. **/
	public run_registered_tests(context: Context): DocumentationTestResult {
		try {
			runInContext(
				`globalThis.__documentation_test_result__ = { done: false, error: '' }; Promise.resolve().then(async () => { for (const callback of ${TYPESCRIPT_TEST_CALLBACKS_KEY}) { try { await callback(); } catch (error) { throw new Error(String(${TYPESCRIPT_TEST_CALLBACK_NAMES_KEY}.get(callback)) + ": " + String(error)); } } }).then(() => { __documentation_test_result__.done = true; }, (error) => { __documentation_test_result__.done = true; __documentation_test_result__.error = String(error); });`,
				context,
				{ filename: "<documentation-tests>", timeout: DOCUMENTATION_EXAMPLE_TIMEOUT_MS },
			);
		} catch (error) {
			return { done: true, error: String(error) };
		}
		return runInContext("__documentation_test_result__", context);
	}
}
