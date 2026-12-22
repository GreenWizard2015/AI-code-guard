import { describe, expect, test } from "@jest/globals";
import { TypeScriptModuleMatchResult } from "src/parser/type_script_ast/type_script_module_match_result";

describe("TypeScriptModuleMatchResult", () => {
	test("dispatches the matched value", () => {
		const result = new TypeScriptModuleMatchResult({ matched_values: new Map<boolean, string>([[true, "node"]]) });
		const observed = result.visit(
			(value) => `matched:${value}`,
			() => "unmatched",
		);

		expect(observed).toBe("matched:node");
	});

	test("dispatches unmatched states without a value", () => {
		const result = new TypeScriptModuleMatchResult<string>({ matched_values: new Map<boolean, string>() });
		const observed = result.visit(
			(value) => `matched:${value}`,
			() => "unmatched",
		);

		expect(observed).toBe("unmatched");
	});
});
