import { describe, expect, test } from "@jest/globals";
import { LintStageTimer } from "src/lint_stage_timer";
import type { ViolationContract } from "src/reporting_protocols";
import { JestBindingIndex } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_binding_index";
import { JestTestRules } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_test_rule_composition";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { TestModuleResolver } from "tests/rules/typescript/syntax-rules/test-module-resolver";
import ts from "typescript";

/** Responsibilities: _Jest test case suite membership regression cases_. **/
describe("Jest test in describe rule", () => {
	test("reports top-level it, test, and each calls", () => {
		const source_file = ts.createSourceFile(
			"tests/jest-test-in-describe.test.ts",
			[
				'import { expect, it, test } from "@jest/globals";',
				"it('top-level it', () => { expect(true).toBe(true); });",
				"test('top-level test', () => { expect(true).toBe(true); });",
				"it.each([[true]])('top-level each', (value) => { expect(value).toBe(true); });",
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

		const violation_lines = violations
			.filter((violation) => violation.rule_id() === "typescript-jest-test-in-describe")
			.map((violation) => violation.line());
		expect({
			count: violation_lines.length,
			it_call: violation_lines[0],
			test_call: violation_lines[1],
			each_call: violation_lines[2],
		}).toEqual({ count: 3, it_call: 2, test_call: 3, each_call: 4 });
	});

	test("allows it and test calls, including each, inside describe", () => {
		const source_file = ts.createSourceFile(
			"tests/jest-test-in-describe-valid.test.ts",
			[
				'import { describe, expect, it, test } from "@jest/globals";',
				"describe('suite', () => {",
				"  it('it case', () => { expect(true).toBe(true); });",
				"  test('test case', () => { expect(true).toBe(true); });",
				"  it.each([[true]])('it.each case', (value) => { expect(value).toBe(true); });",
				"  test.each([[true]])('test.each case', (value) => { expect(value).toBe(true); });",
				"  describe('nested suite', () => {",
				"    it('nested it case', () => { expect(true).toBe(true); });",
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

		expect(violations.filter((violation) => violation.rule_id() === "typescript-jest-test-in-describe")).toEqual([]);
	});
});
