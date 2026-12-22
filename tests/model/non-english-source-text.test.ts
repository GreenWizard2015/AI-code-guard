import { describe, expect, test } from "@jest/globals";
import { RULE_DOCUMENT_PATHS_BY_ID, RULE_LANGUAGE_BY_ID } from "constants/constants";
import { PYTHON_LANGUAGE, TYPESCRIPT_CACHE_OWNER } from "src/constants";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import { NonEnglishSourceTextRules } from "src/rules/support/non_english_source_text_rules";
import { TypeScriptSourceTextScanner } from "src/rules/support/type_script_source_text_scanner";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import type { RuleContract } from "src/reporting_protocols";
import { RuleParameterName } from "src/types";
import { RuleParameters } from "src/rule_parameters";
import { UnicodeSourceSamples } from "tests/model/unicode-source-samples";

describe("diagnostic rule metadata and non-English source text", () => {
	test("exposes coding rules through the RuleContract interface", () => {
		const rule: RuleContract = new DiagnosticRule("typescript-console-mock-in-test");
		const expected_violation = rule.violation("fixture.ts", 1);
		const contract_violation = rule.violation("fixture.ts", 1);
		expect({
			contract_result: {
				message: contract_violation.message(),
				hint: contract_violation.hint(),
				rule_id: contract_violation.rule_id(),
			},
			created_result: {
				message: expected_violation.message(),
				hint: expected_violation.hint(),
				rule_id: expected_violation.rule_id(),
			},
		}).toEqual({
			contract_result: {
				message: "do not mock console in tests",
				hint: "assert the returned value or collected diagnostics directly. Do not: mock console methods to verify behavior.",
				rule_id: "typescript-console-mock-in-test",
			},
			created_result: {
				message: "do not mock console in tests",
				hint: "assert the returned value or collected diagnostics directly. Do not: mock console methods to verify behavior.",
				rule_id: "typescript-console-mock-in-test",
			},
		});
	});

	test("renders message templates when creating violations", () => {
		const rule = new DiagnosticRule("class-size");
		const violation = rule.parameterized_violation(
			"fixture.ts",
			3,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "4"]])),
		);
		expect({
			file: violation.file(),
			line: violation.line(),
			message: violation.message(),
			hint: violation.hint(),
			rule_id: violation.rule_id(),
			scope_category: violation.scope_category(),
		}).toEqual({
			file: "fixture.ts",
			line: 3,
			message: "class has too many methods (found 4)",
			hint: expect.stringContaining("split the class"),
			rule_id: "class-size",
			scope_category: "file",
		});
	});

	test("accepts each language-specific rule for its source language", () => {
		const python_rule = new DiagnosticRule("python-test-shape");
		const typescript_rule = new DiagnosticRule("typescript-in-operator");
		expect({
			python_result: python_rule.violation("tests/example_test.py", 1).rule_id(),
			typescript_result: typescript_rule.violation("src/example.ts", 1).rule_id(),
		}).toEqual({
			python_result: "python-test-shape",
			typescript_result: "typescript-in-operator",
		});
	});

	test("uses the registry scope to resolve shared and language-specific rule documents", () => {
		const shared_rule = new DiagnosticRule("explicit-return-type");
		const python_rule = new DiagnosticRule("python-test-shape");
		const typescript_rule = new DiagnosticRule("typescript-in-operator");
		expect({
			typescript_language: RULE_LANGUAGE_BY_ID.get("typescript-in-operator"),
			python_language: RULE_LANGUAGE_BY_ID.get("python-test-shape"),
			shared_typescript_language: TYPESCRIPT_CACHE_OWNER,
			shared_python_language: PYTHON_LANGUAGE,
			typescript_path: RULE_DOCUMENT_PATHS_BY_ID.get("typescript-in-operator"),
			python_path: RULE_DOCUMENT_PATHS_BY_ID.get("python-test-shape"),
			shared_paths: RULE_DOCUMENT_PATHS_BY_ID.get("explicit-return-type"),
			shared_typescript_result: shared_rule.violation("source.ts", 1).rule_id(),
			shared_python_result: shared_rule.violation("source.py", 1).rule_id(),
			python_support: [python_rule.supports_file("source.py"), python_rule.supports_file("source.ts")],
			typescript_support: [typescript_rule.supports_file("source.ts"), typescript_rule.supports_file("source.py")],
		}).toEqual({
			typescript_language: "typescript",
			python_language: "python",
			shared_typescript_language: "typescript",
			shared_python_language: "python",
			typescript_path: ["docs/rules/typescript/in-operator.md"],
			python_path: ["docs/rules/python/test-shape.md"],
			shared_paths: ["docs/rules/typescript/explicit-return-type.md", "docs/rules/python/explicit-return-type.md"],
			shared_typescript_result: "explicit-return-type",
			shared_python_result: "explicit-return-type",
			python_support: [true, false],
			typescript_support: [true, false],
		});
	});

	test("uses distinct rule IDs for informational and warning variants", () => {
		const info_rule = new DiagnosticRule("type-info");
		const warning_rule = new DiagnosticRule("type-warning");
		const info = info_rule.parameterized_violation(
			"fixture.ts",
			1,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Subject, "return type"],
					[RuleParameterName.Type, "unknown"],
				]),
			),
		);
		const warning = warning_rule.parameterized_violation(
			"fixture.ts",
			2,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Subject, 'field "value"'],
					[RuleParameterName.Type, "unknown"],
				]),
			),
		);
		expect([info.rule_id(), info.scope_category()]).toEqual(["type-info", "file"]);
		expect([warning.rule_id(), warning.scope_category()]).toEqual(["type-warning", "file"]);
	});

	test("returns no diagnostics for ASCII-only production source", () => {
		const rules = new NonEnglishSourceTextRules(new DiagnosticRule("non-english-source-text"));
		const violations = rules.source_violations({
			file: "sample.ts",
			text: 'export const label = "plain ASCII"; // ordinary comment',
			language: "typescript",
			test_file: false,
			docstring_spans: [],
		});

		expect(violations).toHaveLength(0);
	});

	test("reports non-English comments but allows localized TypeScript strings", () => {
		const samples = new UnicodeSourceSamples();
		const rules = new NonEnglishSourceTextRules(new DiagnosticRule("non-english-source-text"));
		const source = [
			`// ${samples.greeting()}`,
			'const message = "Welcome";',
			`const label = "${samples.cjk_greeting()}";`,
			"/*",
			` * ${samples.greeting()}`,
			" */",
		].join("\n");
		const violations = rules.source_violations({
			file: "sample.ts",
			text: source,
			language: "typescript",
			test_file: false,
			docstring_spans: [],
		});

		expect(violations.map((violation) => violation.line())).toEqual([1, 4]);
	});

	test("checks test comments but allows test string literals", () => {
		const rules = new NonEnglishSourceTextRules(new DiagnosticRule("non-english-source-text"));
		const samples = new UnicodeSourceSamples();
		const source = [`// ${samples.greeting()}`, `const message = "${samples.greeting()}";`].join("\n");

		expect(
			rules
				.source_violations({
					file: "tests/fixture.test.ts",
					text: source,
					language: "typescript",
					test_file: true,
					docstring_spans: [],
				})
				.map((item) => item.line()),
		).toEqual([1]);
	});

	test("allows non-English template text and ignores identifiers and interpolation code", () => {
		const samples = new UnicodeSourceSamples();
		const rules = new NonEnglishSourceTextRules(new DiagnosticRule("non-english-source-text"));
		const source = [
			`const message = \`${samples.cjk_greeting()} \${userName}\`;`,
			`const other = \`\${${samples.identifier()}}\`;`,
			'const café = "déjà vu";',
		].join("\n");
		const violations = rules.source_violations({
			file: "sample.ts",
			text: source,
			language: "typescript",
			test_file: false,
			docstring_spans: [],
		});

		expect(violations.map((violation) => violation.line())).toEqual([]);
	});

	test("keeps TypeScript comment locations after repeated tokens", () => {
		const samples = new UnicodeSourceSamples();
		const rules = new NonEnglishSourceTextRules(new DiagnosticRule("non-english-source-text"));
		const violations = rules.source_violations({
			file: "sample.ts",
			text: [
				`// ${samples.greeting()}`,
				"const first = 1;",
				`/* ${samples.greeting()} */`,
				"const second = 2;",
				`// ${samples.farewell()}`,
			].join("\n"),
			language: "typescript",
			test_file: false,
			docstring_spans: [],
		});

		expect({
			violation_count: violations.length,
			first_line: violations.some((violation) => violation.line() === 1),
			third_line: violations.some((violation) => violation.line() === 3),
			fifth_line: violations.some((violation) => violation.line() === 5),
		}).toEqual({
			violation_count: 3,
			first_line: true,
			third_line: true,
			fifth_line: true,
		});
	});

	test("records TypeScript columns for comments and string literals", () => {
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const scanner = new TypeScriptSourceTextScanner(
			'  const label = "message"; // note\n',
			ast_adapters.source_inspection.source_text_scanner,
		);
		const occurrences = scanner.scan();
		const string_occurrence = occurrences.find((occurrence) => occurrence.kind === "string");
		const comment_occurrence = occurrences.find((occurrence) => occurrence.kind === "comment");
		let string_column: number | undefined;
		let comment_column: number | undefined;
		if (string_occurrence !== undefined) {
			string_column = string_occurrence.column;
		}
		if (comment_occurrence !== undefined) {
			comment_column = comment_occurrence.column;
		}

		expect({
			occurrence_count: occurrences.length,
			string_column,
			comment_column,
		}).toEqual({ occurrence_count: 2, string_column: 16, comment_column: 27 });
	});

	test("keeps token line numbers across CRLF and multiline comments", () => {
		const source = 'const first = "a";\r\n/* first line\nsecond line */\r\nconst last = "b";';
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const scanner = new TypeScriptSourceTextScanner(
			source,
			ast_adapters.source_inspection.source_text_scanner,
		);
		const occurrences = scanner.scan();

		expect({
			occurrence_count: occurrences.length,
			first_string_line: occurrences.some((occurrence) => occurrence.kind === "string" && occurrence.line === 1),
			comment_line: occurrences.some((occurrence) => occurrence.kind === "comment" && occurrence.line === 2),
			last_string_line: occurrences.some((occurrence) => occurrence.kind === "string" && occurrence.line === 4),
		}).toEqual({
			occurrence_count: 3,
			first_string_line: true,
			comment_line: true,
			last_string_line: true,
		});
	});
});
