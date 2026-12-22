import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TestFixture } from "tests/core/test-fixture";

describe("TypeScript AST adapter contracts", () => {
	test("limits external AST predicates to adapter protocols", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"typescript-adapter.ts": [
					'import type ts from "typescript";',
					"interface TypeScriptModuleAdapterProtocol {",
					"  callable_expression(node: ts.Expression): node is ts.ArrowFunction | ts.FunctionExpression;",
					"  is_named_property(node: ts.Node): node is ts.PropertyDeclaration & { name: ts.Identifier };",
					"}",
				].join("\n"),
				"project-contract.ts": [
					'import type ts from "typescript";',
					"interface ProjectAdapterProtocol {",
					"  callable_expression(node: ts.Expression): node is ts.ArrowFunction | ts.FunctionExpression;",
					"  is_named_property(node: ts.Node): node is ts.PropertyDeclaration & { name: ts.Identifier };",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				LintRunConfiguration.prototype.lint_report.call(production_lint_configuration, options, mode).report.violations,
		);
		const external_guards = violations.filter(
			(violation) => violation.file() === "typescript-adapter.ts" && violation.rule_id() === "typescript-type-guard",
		).length;
		const project_guards = violations.filter(
			(violation) => violation.file() === "project-contract.ts" && violation.rule_id() === "typescript-type-guard",
		).length;
		expect({ external_guards, project_guards }).toEqual({ external_guards: 0, project_guards: 2 });
	});

	test("recognizes only imported TypeScript API adapter members", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"typescript-adapter.ts": [
					'import ts from "typescript";',
					'import type { TypeScriptModuleAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";',
					"class TypeScriptModuleAdapter implements TypeScriptModuleAdapterProtocol {",
					"  public isIdentifier(node: ts.Node): node is ts.Identifier { return ts.isIdentifier(node); }",
					"}",
				].join("\n"),
				"project-adapter.ts": [
					'import ts from "typescript";',
					"interface ProjectAdapterProtocol {}",
					"class ProjectAdapter implements ProjectAdapterProtocol {",
					"  public isIdentifier(node: ts.Node): node is ts.Identifier { return ts.isIdentifier(node); }",
					"}",
				].join("\n"),
				"adapter-lookalike.ts": [
					'import ts from "typescript";',
					'import type { TypeScriptModuleAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";',
					"class TypeScriptModuleAdapter implements TypeScriptModuleAdapterProtocol {",
					"  public isIdentifier(node: ts.Node): node is ts.Identifier { return true; }",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				LintRunConfiguration.prototype.lint_report.call(production_lint_configuration, options, mode).report.violations,
		);
		/** Responsibilities: _TypeScript API naming analysis_. **/
		const naming_findings = (file_name: string): number =>
			violations.filter((violation) => violation.file() === file_name && violation.rule_id() === "naming").length;
		expect({
			external_api_name: naming_findings("typescript-adapter.ts"),
			ordinary_adapter_name: naming_findings("project-adapter.ts"),
			lookalike_name: naming_findings("adapter-lookalike.ts"),
		}).toEqual({ external_api_name: 0, ordinary_adapter_name: 1, lookalike_name: 1 });
	});
});
