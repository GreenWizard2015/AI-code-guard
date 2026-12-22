import { describe, expect, test } from "@jest/globals";
import { PythonFStringExpressionScanner } from "src/rules/support/python_source_text/python_f_string_expression_scanner";
import { PythonQuoteTransitions } from "src/rules/support/python_source_text/python_quote_transitions";
import { PythonSourceTextScanner } from "src/rules/support/python_source_text/python_source_text_scanner";

describe("Python source text scanner", () => {
	test("keeps braces inside nested f-string expressions out of trailing literal text", () => {
		const scanner = new PythonSourceTextScanner(
			new PythonQuoteTransitions(new PythonFStringExpressionScanner()),
		);
		const occurrences = scanner.scan(`message = f"{ {'key': '}'} } trailing"`);

		expect(occurrences.some((occurrence) => occurrence.kind === "string" && occurrence.text.includes("trailing"))).toBe(
			true,
		);
	});

	test("starts a fresh expression state for the next source scan", () => {
		const scanner = new PythonSourceTextScanner(
			new PythonQuoteTransitions(new PythonFStringExpressionScanner()),
		);
		scanner.scan(`unfinished = f"{call(`);
		const occurrences = scanner.scan('message = f"{items[0]} tail"');

		expect(occurrences.some((occurrence) => occurrence.kind === "string" && occurrence.text.includes("tail"))).toBe(
			true,
		);
	});

	test("preserves multiline quote state and separates comments from literal text", () => {
		const scanner = new PythonSourceTextScanner(
			new PythonQuoteTransitions(new PythonFStringExpressionScanner()),
		);
		const occurrences = scanner.scan('value = """first\nsecond # inside\nthird""" # outside');
		const first_string = occurrences[0];
		const second_string = occurrences[1];
		const outside_comment = occurrences[2];
		const third_string = occurrences[3];

		expect({
			count: occurrences.length,
			first_string,
			second_string,
			outside_comment,
			third_string,
		}).toEqual({
			count: 4,
			first_string: { line: 1, column: 8, text: "first", kind: "string" },
			second_string: { line: 2, column: 0, text: "second # inside", kind: "string" },
			outside_comment: { line: 3, column: 9, text: "# outside", kind: "comment" },
			third_string: { line: 3, column: 0, text: "third", kind: "string" },
		});
	});

	test("resets quote and expression state between line-list scans", () => {
		const scanner = new PythonSourceTextScanner(
			new PythonQuoteTransitions(new PythonFStringExpressionScanner()),
		);
		scanner.scan_lines(['value = """unfinished']);
		const occurrences = scanner.scan_lines(['message = "finished" # trailing']);

		expect(occurrences.map(({ line, text, kind }) => ({ line, text, kind }))).toEqual([
			{ line: 1, text: "# trailing", kind: "comment" },
			{ line: 1, text: "finished", kind: "string" },
		]);
	});
});
