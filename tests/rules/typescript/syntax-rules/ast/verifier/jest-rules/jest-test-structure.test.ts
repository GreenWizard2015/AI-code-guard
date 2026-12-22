import { describe, expect, test } from "@jest/globals";
import { LintStageTimer } from "src/lint_stage_timer";
import type { ViolationContract } from "src/reporting_protocols";
import { JestBindingIndex } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_binding_index";
import { JestTestRules } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_test_rule_composition";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { TestModuleResolver } from "tests/rules/typescript/syntax-rules/test-module-resolver";
import ts from "typescript";

describe("AST-detectable Jest rule cases", () => {
	test("requires one flat top-level Jest describe", () => {
		const source_file = ts.createSourceFile(
			"tests/jest-structure.test.ts",
			[
				"describe('outer', () => {",
				"  describe('nested', () => { test('nested test', () => {}); });",
				"});",
				"describe('second', () => { test('second test', () => {}); });",
			].join("\n"),
			ts.ScriptTarget.Latest,
			true,
			ts.ScriptKind.TS,
		);
		const violations: ViolationContract[] = [];
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const rules = new JestTestRules({
			file: source_file.fileName,
			source_file,
			bindings: new JestBindingIndex(source_file, ast_adapters),
			stage_timer: new LintStageTimer(),
			ast_adapters,
			expression_names: new TypeScriptExpressionNames(),
		});
		rules.append_violations(violations, new TestModuleResolver());

		expect(violations.map((violation) => violation.rule_id())).toEqual(
			expect.arrayContaining(["typescript-jest-describe-count", "typescript-jest-nested-describe"]),
		);
	});

	test("counts namespace-qualified top-level Jest describes", () => {
		const source_file = ts.createSourceFile(
			"tests/jest-namespace-structure.test.ts",
			[
				"import * as jest_globals from '@jest/globals';",
				"describe('recognized', () => { test('first', () => {}); });",
				"jest_globals.describe('namespace-qualified', () => {});",
				"jest_globals['describe']('computed namespace-qualified', () => {});",
			].join("\n"),
			ts.ScriptTarget.Latest,
			true,
			ts.ScriptKind.TS,
		);
		const violations: ViolationContract[] = [];
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const rules = new JestTestRules({
			file: source_file.fileName,
			source_file,
			bindings: new JestBindingIndex(source_file, ast_adapters),
			stage_timer: new LintStageTimer(),
			ast_adapters,
			expression_names: new TypeScriptExpressionNames(),
		});
		rules.append_violations(violations, new TestModuleResolver());

		expect(violations.filter((violation) => violation.rule_id() === "typescript-jest-describe-count")).toHaveLength(1);
	});

	test("does not treat expect calls as Jest suites", () => {
		const source_file = ts.createSourceFile(
			"tests/jest-expect-suite-confusion.test.ts",
			[
				"describe('suite', () => {",
				"  test('first', () => {",
				"    const actual = 1;",
				"    expect(actual).toBe(1);",
				"  });",
				"  test('second', () => {",
				"    const actual = 2;",
				"    expect(actual).toBe(2);",
				"  });",
				"});",
			].join("\n"),
			ts.ScriptTarget.Latest,
			true,
			ts.ScriptKind.TS,
		);
		const violations: ViolationContract[] = [];
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const rules = new JestTestRules({
			file: source_file.fileName,
			source_file,
			bindings: new JestBindingIndex(source_file, ast_adapters),
			stage_timer: new LintStageTimer(),
			ast_adapters,
			expression_names: new TypeScriptExpressionNames(),
		});
		rules.append_violations(violations, new TestModuleResolver());

		const suite_violations = violations.filter((violation) =>
			["test-min-count", "typescript-jest-min-size", "typescript-jest-nested-describe"].includes(violation.rule_id()),
		);
		expect(suite_violations).toEqual([]);
	});

	test("keeps per-test diagnostics active when suite structure is invalid", () => {
		const test_lines = [
			"describe('first', () => { test('short', () => {}); });",
			"describe('second', () => {",
			"  test('long', () => {",
			...Array.from({ length: 20 }, (_, index) => `    const value_${index} = ${index};`),
			"  });",
			"});",
		];
		const test_text = test_lines.join("\n");
		const source_file = ts.createSourceFile(
			"tests/invalid-jest-structure.test.ts",
			test_text,
			ts.ScriptTarget.Latest,
			true,
			ts.ScriptKind.TS,
		);
		const violations: ViolationContract[] = [];
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const rules = new JestTestRules({
			file: source_file.fileName,
			source_file,
			bindings: new JestBindingIndex(source_file, ast_adapters),
			stage_timer: new LintStageTimer(),
			ast_adapters,
			expression_names: new TypeScriptExpressionNames(),
		});
		rules.append_violations(violations, new TestModuleResolver());

		expect(violations.filter((violation) => violation.rule_id() === "typescript-jest-describe-count")).toHaveLength(1);
		expect(violations.filter((violation) => violation.rule_id() === "test-max-size")).toHaveLength(1);
	});
});
