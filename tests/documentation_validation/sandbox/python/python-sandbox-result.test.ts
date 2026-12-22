import { describe, expect, test } from "@jest/globals";
import { PythonSandboxResult } from "documentation_validation/sandbox/python/python_sandbox_result";

describe("PythonSandboxResult decoding", () => {
	test.each([
		[
			"timeout",
			{ status: null, stdout: "", stderr: "", error: new Error("interpreter timed out") },
			{ stdout: "Error: interpreter timed out", exit_code: 1 },
		],
		[
			"nonzero process status",
			{ status: 2, stdout: "partial", stderr: "interpreter stderr" },
			{ stdout: "interpreter stderr", exit_code: 2 },
		],
		[
			"malformed successful response",
			{ status: 0, stdout: "not-json", stderr: "" },
			{ stdout: "Python sandbox returned an invalid result.", exit_code: 1, error: "" },
		],
	])("preserves useful diagnostics for a %s", (_name, result, expected_execution) => {
		const process_result = { pid: 1, output: [], signal: null, ...result };
		const sandbox_result = new PythonSandboxResult(process_result);
		const execution = sandbox_result.execution();

		expect(execution).toEqual(expected_execution);
	});
});
