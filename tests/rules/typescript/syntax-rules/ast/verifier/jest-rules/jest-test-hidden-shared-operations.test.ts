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
	test("rejects module shared declarations", () => {
		const source_file = ts.createSourceFile(
			"tests/jest-shared-declarations.test.ts",
			[
				'import { describe, test } from "@jest/globals";',
				"const shared_value = {};",
				"function module_helper() {}",
				"class ModuleHelper {",
				"  run() {}",
				"}",
				"describe('suite', () => {",
				"  test('case', () => { const local_value = {}; expect(local_value).toBeDefined(); });",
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

		const hidden_operation_lines = violations
			.filter((violation) => violation.rule_id() === "test-hidden-operations")
			.map((violation) => violation.line());
		expect({ count: hidden_operation_lines.length, lines: hidden_operation_lines.join("\n") }).toEqual({
			count: 4,
			lines: "2\n3\n4\n5",
		});
	});

	test("rejects suite shared declarations and lifecycle hooks", () => {
		const source_file = ts.createSourceFile(
			"tests/jest-suite-shared-declarations.test.ts",
			[
				'import { describe, test } from "@jest/globals";',
				"describe('suite', () => {",
				"  const suite_value = {};",
				"  function suite_helper() {}",
				"  class SuiteHelper {",
				"    run() {}",
				"  }",
				"  beforeEach(() => {});",
				"  test('case', () => { const local_value = {}; expect(local_value).toBeDefined(); });",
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
		const hidden_operation_lines = violations
			.filter((violation) => violation.rule_id() === "test-hidden-operations")
			.map((violation) => violation.line());

		expect({ count: hidden_operation_lines.length, lines: hidden_operation_lines.join("\n") }).toEqual({
			count: 5,
			lines: "3\n4\n5\n6\n8",
		});
	});
});
