import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import "src/rules/typescript/syntax-rules/types/rest_union/rest_union_rule";
import "src/rules/typescript/syntax-rules/runtime/type_script_basic_rules";
import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { TestFixture } from "tests/core/test-fixture";
describe("coding-lint TypeScript type guard rules", () => {
	test("rejects TypeScript is type guards", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const lint_configuration: LintRunConfiguration = test_fixture.lint_configuration();
		const files = {
			"type-guard.ts": [
				"class User {}",
				"function is_user(value: unknown): value is User {",
				"  return value instanceof User;",
				"}",
				"function is_user_by_prototype(value: unknown): boolean {",
				"  return User.prototype.isPrototypeOf(value);",
				"}",
			].join("\n"),
		};
		const violations = test_fixture.with_lint_request(
			lint_configuration,
			files,
			(production_lint_configuration, options, mode) =>
				LintRunConfiguration.prototype.lint_report.call(production_lint_configuration, options, mode).report.violations,
		);

		expect({
			type_guard: violations
				.filter((item) => item.rule_id() === "typescript-type-guard")
				.map((item) => ({ file: item.file(), rule_id: item.rule_id(), scope_category: item.scope_category() })),
			instance_checks: violations
				.filter((item) => item.rule_id() === "typescript-instanceof")
				.map((item) => `${item.file()}:${item.line()}`),
		}).toEqual({
			type_guard: [{ file: "type-guard.ts", rule_id: "typescript-type-guard", scope_category: "project" }],
			instance_checks: ["type-guard.ts:3", "type-guard.ts:6"],
		});
	});

	test("allows AST narrowing only in the imported TypeScript module adapter", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const lint_configuration = test_fixture.lint_configuration();
		const violations = test_fixture.with_lint_request(
			lint_configuration,
			{
				"typescript-adapter.ts": [
					'import type ts from "typescript";',
					"interface TypeScriptModuleAdapterProtocol {",
					"  callable_expression(node: ts.Expression): node is ts.ArrowFunction | ts.FunctionExpression;",
					"}",
				].join("\n"),
				"typescript-adapter-implementation.ts": [
					'import type ts from "typescript";',
					"interface TypeScriptModuleAdapterProtocol {",
					"  isCallExpression(node: ts.Node): node is ts.CallExpression;",
					"}",
					"class TypeScriptModuleAdapter implements TypeScriptModuleAdapterProtocol {",
					"  public isCallExpression(node: ts.Node): node is ts.CallExpression {",
					"    return ts.isCallExpression(node);",
					"  }",
					"}",
				].join("\n"),
				"grouped-module-adapter.ts": [
					'import type ts from "typescript";',
					"interface TypeScriptModuleExpressionShapeAdapterProtocol {",
					"  isIdentifier(node: ts.Node): node is ts.Identifier;",
					"}",
				].join("\n"),
				"grouped-ast-adapter.ts": [
					'import type ts from "typescript";',
					"interface TypeScriptAstTypeNodeAdapterProtocol {",
					"  is_type_node(node: ts.Node): node is ts.TypeNode;",
					"}",
				].join("\n"),
				"module-binding-adapter.ts": [
					'import type ts from "typescript";',
					"interface ModuleBindingAdapterProtocol {",
					"  is_import_declaration(node: ts.Node): node is ts.ImportDeclaration;",
					"}",
				].join("\n"),
				"project-adapter.ts": [
					'import type ts from "typescript";',
					"interface ProjectAdapterProtocol { is_identifier(node: ts.Node): node is ts.Identifier; }",
				].join("\n"),
				"same-name-wrong-target.ts": [
					'import type ts from "typescript";',
					"interface TypeScriptModuleAdapterProtocol { is_text(node: unknown): node is string; }",
				].join("\n"),
				"lookalike.ts": [
					"interface TypeScriptModuleAdapterProtocol { is_identifier(node: unknown): node is string; }",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				LintRunConfiguration.prototype.lint_report.call(production_lint_configuration, options, mode).report.violations,
		);
		const adapter_guards = violations.filter(
			(violation) => violation.file() === "typescript-adapter.ts" && violation.rule_id() === "typescript-type-guard",
		).length;
		const adapter_implementation_guards = violations.filter(
			(violation) =>
				violation.file() === "typescript-adapter-implementation.ts" && violation.rule_id() === "typescript-type-guard",
		).length;
		const grouped_adapter_guards = violations.filter(
			(violation) =>
				["grouped-module-adapter.ts", "grouped-ast-adapter.ts", "module-binding-adapter.ts"].includes(
					violation.file(),
				) && violation.rule_id() === "typescript-type-guard",
		).length;
		const project_guards = violations.filter(
			(violation) => violation.file() === "project-adapter.ts" && violation.rule_id() === "typescript-type-guard",
		).length;
		const lookalike_guards = violations.filter(
			(violation) => violation.file() === "lookalike.ts" && violation.rule_id() === "typescript-type-guard",
		).length;
		const same_name_wrong_target_guards = violations.filter(
			(violation) =>
				violation.file() === "same-name-wrong-target.ts" && violation.rule_id() === "typescript-type-guard",
		).length;
		expect({
			adapter_guards,
			adapter_implementation_guards,
			grouped_adapter_guards,
			project_guards,
			lookalike_guards,
			same_name_wrong_target_guards,
		}).toEqual({
			adapter_guards: 0,
			adapter_implementation_guards: 0,
			grouped_adapter_guards: 0,
			project_guards: 1,
			lookalike_guards: 1,
			same_name_wrong_target_guards: 1,
		});
	});

	test.each([
		{ method_name: "is_array_literal", api_name: "isArrayLiteralExpression", type_name: "ArrayLiteralExpression" },
		{ method_name: "is_element_access", api_name: "isElementAccessExpression", type_name: "ElementAccessExpression" },
		{ method_name: "is_object_literal", api_name: "isObjectLiteralExpression", type_name: "ObjectLiteralExpression" },
		{
			method_name: "is_property_access",
			api_name: "isPropertyAccessExpression",
			type_name: "PropertyAccessExpression",
		},
		{
			method_name: "is_shorthand_assignment",
			api_name: "isShorthandPropertyAssignment",
			type_name: "ShorthandPropertyAssignment",
		},
		{ method_name: "is_non_null", api_name: "isNonNullExpression", type_name: "NonNullExpression" },
		{ method_name: "is_postfix_unary", api_name: "isPostfixUnaryExpression", type_name: "PostfixUnaryExpression" },
		{ method_name: "is_prefix_unary", api_name: "isPrefixUnaryExpression", type_name: "PrefixUnaryExpression" },
		{ method_name: "is_type_assertion", api_name: "isTypeAssertionExpression", type_name: "TypeAssertion" },
		{ method_name: "is_type_of", api_name: "isTypeOfExpression", type_name: "TypeOfExpression" },
		{ method_name: "is_for_in", api_name: "isForInStatement", type_name: "ForInStatement" },
		{ method_name: "is_for_of", api_name: "isForOfStatement", type_name: "ForOfStatement" },
	])(
		"keeps project protocol guards visible for direct adapter delegate aliases $method_name",
		({ method_name, api_name, type_name }) => {
			const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
			const lint_configuration: LintRunConfiguration = test_fixture.lint_configuration();
			const source = [
				'import ts from "typescript";',
				`interface SyntaxNodeAdapterProtocol { ${method_name}(node: ts.Node): node is ts.${type_name}; }`,
				`class SyntaxNodeAdapter implements SyntaxNodeAdapterProtocol { ${method_name}(node: ts.Node): node is ts.${type_name} { return ts.${api_name}(node); } }`,
			].join("\n");
			const violations = test_fixture.with_lint_request(
				lint_configuration,
				{ "adapter.ts": source },
				(production_lint_configuration, options, mode) =>
					LintRunConfiguration.prototype.lint_report.call(production_lint_configuration, options, mode).report
						.violations,
			);

			expect(violations.filter((item) => item.rule_id() === "typescript-type-guard")).toHaveLength(1);
		},
	);
});
