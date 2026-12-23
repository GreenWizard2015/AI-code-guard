import { describe, expect, test } from "@jest/globals";
import { LintStageTimer } from "src/lint_stage_timer";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import type { ViolationContract } from "src/reporting_protocols";
import { JestBindingIndex } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_binding_index";
import { JestTestRules } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_test_rule_composition";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { TestModuleResolver } from "tests/rules/typescript/syntax-rules/test-module-resolver";
import ts from "typescript";

describe("AST-detectable Jest rule cases", () => {
	test("allows local values and parameterized test cases", () => {
		const source_file = ts.createSourceFile(
			"tests/jest-parameterized-test-locals.test.ts",
			[
				'import { describe, test } from "@jest/globals";',
				"describe.each([1, 2])('suite %i', (suite_value) => {",
				"  test.each([1, 2])('case %i', (case_value) => {",
				"    const local_value = suite_value + case_value;",
				"    expect(local_value).toBeGreaterThan(0);",
				"  });",
				"});",
			].join("\n"),
			ts.ScriptTarget.Latest,
			true,
			ts.ScriptKind.TS,
		);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const violations: ViolationContract[] = [];
		const rules = new JestTestRules({
			file: source_file.fileName,
			source_file,
			bindings: new JestBindingIndex(source_file, ast_adapters),
			stage_timer: new LintStageTimer(),
			ast_adapters,
			expression_names: new TypeScriptExpressionNames(),
		});
		rules.append_violations(violations, new TestModuleResolver());
		const hidden_operation_count = violations.filter(
			(violation) => violation.rule_id() === "test-hidden-operations",
		).length;

		expect(hidden_operation_count).toBe(0);
	});

	test("allows local values when a test callback is followed by a timeout", () => {
		const source_file = ts.createSourceFile(
			"tests/jest-test-timeout-locals.test.ts",
			[
				'import { describe, test } from "@jest/globals";',
				"describe('timeout callback', () => {",
				"  test('case', () => { const local_value = 'ready'; expect(local_value).toBe('ready'); }, 30000);",
				"});",
			].join("\n"),
			ts.ScriptTarget.Latest,
			true,
			ts.ScriptKind.TS,
		);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const violations: ViolationContract[] = [];
		const rules = new JestTestRules({
			file: source_file.fileName,
			source_file,
			bindings: new JestBindingIndex(source_file, ast_adapters),
			stage_timer: new LintStageTimer(),
			ast_adapters,
			expression_names: new TypeScriptExpressionNames(),
		});
		rules.append_violations(violations, new TestModuleResolver());
		const hidden_operation_count = violations.filter(
			(violation) => violation.rule_id() === "test-hidden-operations",
		).length;

		expect(hidden_operation_count).toBe(0);
	});

	test("applies callable size limits to individual Jest tests", () => {
		const test_source_lines = [
			"describe('test size', () => {",
			"  test('large test', () => {",
			Array.from({ length: 20 }, (_, index) => `    const value_${index} = ${index};`).join("\n"),
			"  });",
			"  test('small test', () => {});",
			"  test('one assertion', () => { expect(true).toBe(true); });",
			"  test('expression callback', () => expect(true).toBe(true));",
			"  test('minimum boundary', () => { const value = true; expect(value).toBe(true); });",
			"  test('maximum boundary', () => {",
			Array.from({ length: 13 }, (_, index) => `    const boundary_${index} = ${index};`).join("\n"),
			"    expect(boundary_12).toBe(12);",
			"  });",
			"});",
		];
		const source_file = ts.createSourceFile(
			"tests/jest-test-size.test.ts",
			test_source_lines.join("\n"),
			ts.ScriptTarget.Latest,
			true,
			ts.ScriptKind.TS,
		);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const violations: ViolationContract[] = [];
		const rules = new JestTestRules({
			file: source_file.fileName,
			source_file,
			bindings: new JestBindingIndex(source_file, ast_adapters),
			stage_timer: new LintStageTimer(),
			ast_adapters,
			expression_names: new TypeScriptExpressionNames(),
		});
		rules.append_violations(violations, new TestModuleResolver());
		const test_size_count = violations.filter((violation) => violation.rule_id() === "test-max-size").length;
		const minimum_size_count = violations.filter((violation) => violation.rule_id() === "test-min-size").length;

		expect({ test_size_count, minimum_size_count }).toEqual({ test_size_count: 1, minimum_size_count: 3 });
	});
});
