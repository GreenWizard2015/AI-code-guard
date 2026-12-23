import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TestFixture } from "tests/core/test-fixture";

describe("external AST adapter boundary intersections", () => {
	test("allows compiler intersections only in approved imported adapter protocols", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const lint_configuration = fixture.lint_configuration();
		const violations = fixture.with_lint_request(
			lint_configuration,
			{
				"external-adapter.ts": [
					'import ts from "typescript";',
					"interface TypeScriptBindingAnalysisAdapterProtocol {",
					"  is_variable(node: ts.Node): node is ts.VariableDeclaration & { name: ts.Identifier; initializer: ts.Expression };",
					"  is_function(node: ts.Node): node is ts.FunctionDeclaration & { name: ts.Identifier; body: ts.FunctionBody };",
					"  is_module_import(node: ts.Node): node is ts.ImportDeclaration & { moduleSpecifier: ts.StringLiteral };",
					"}",
					"interface ProjectBindingProtocol {",
					"  is_variable(node: ts.Node): node is ts.VariableDeclaration & { name: ts.Identifier; initializer: ts.Expression };",
					"  is_module_import(node: ts.Node): node is ts.ImportDeclaration & { moduleSpecifier: ts.StringLiteral };",
					"}",
					"interface TypeScriptBindingLookalikeProtocol {",
					"  is_variable(node: ts.Node): node is ts.VariableDeclaration & { name: ts.Identifier; initializer: ts.Expression };",
					"}",
					'import type ts from "typescript";',
					"interface TypeScriptBindingTypeOnlyProtocol {",
					"  is_variable(node: ts.Node): node is ts.VariableDeclaration & { name: ts.Identifier; initializer: ts.Expression };",
					"}",
				].join("\n"),
				"external-adapter-type-only.ts": [
					'import type ts from "typescript";',
					'interface TypeScriptBindingAnalysisAdapterProtocol extends Pick<typeof ts, "isIdentifier"> {',
					"  is_variable(node: ts.Node): node is ts.VariableDeclaration & { name: ts.Identifier; initializer: ts.Expression };",
					"}",
				].join("\n"),
			},
			(configuration, options, mode) =>
				LintRunConfiguration.prototype.lint_report.call(configuration, options, mode).report.violations,
		);
		const boundary_findings = violations.filter(
			(violation) => violation.rule_id() === "typescript-type-guard" && violation.file() === "external-adapter.ts",
		);
		expect({
			approved_variable_guard: boundary_findings.some((finding) => finding.line() === 3),
			approved_function_guard: boundary_findings.some((finding) => finding.line() === 4),
			approved_module_import_guard: boundary_findings.some((finding) => finding.line() === 5),
			project_variable_guard: boundary_findings.some((finding) => finding.line() === 8),
			project_module_import_guard: boundary_findings.some((finding) => finding.line() === 9),
			lookalike_guard: boundary_findings.some((finding) => finding.line() === 12),
			type_only_guard: boundary_findings.some((finding) => finding.line() === 16),
			type_only_approved_guard: violations.some(
				(finding) =>
					finding.rule_id() === "typescript-type-guard" &&
					finding.file() === "external-adapter-type-only.ts" &&
					finding.line() === 3,
			),
		}).toEqual({
			approved_variable_guard: false,
			approved_function_guard: false,
			approved_module_import_guard: false,
			project_variable_guard: true,
			project_module_import_guard: true,
			lookalike_guard: true,
			type_only_guard: true,
			type_only_approved_guard: false,
		});
	});

	test("recognizes native import spelling only for approved TypeScript protocols", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const lint_configuration = fixture.lint_configuration();
		const violations = fixture.with_lint_request(
			lint_configuration,
			{
				"external-import.ts": [
					'import ts from "typescript";',
					"interface TypeScriptModuleAnalysisAdapterProtocol {",
					"  module_import_with_string_specifier(node: ts.Node): node is ts.ImportDeclaration & { moduleSpecifier: ts.StringLiteral };",
					"}",
					"interface ProjectModuleProtocol {",
					"  module_import_with_string_specifier(node: ts.Node): node is ts.ImportDeclaration & { moduleSpecifier: ts.StringLiteral };",
					"}",
				].join("\n"),
			},
			(configuration, options, mode) =>
				LintRunConfiguration.prototype.lint_report.call(configuration, options, mode).report.violations,
		);
		const naming_findings = violations.filter(
			(violation) => violation.rule_id() === "contract-naming" && violation.file() === "external-import.ts",
		);
		expect({ project_module_spelling: naming_findings.some((finding) => finding.line() === 5) }).toEqual({
			project_module_spelling: true,
		});
	});

	test("recognizes only direct API delegates with forwarded parameters", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const lint_configuration = fixture.lint_configuration();
		const violations = fixture.with_lint_request(
			lint_configuration,
			{
				"external-delegate.ts": [
					'import ts from "typescript";',
					'interface TypeScriptAstNamedDeclarationAdapterProtocol extends Pick<typeof ts, "isIdentifier"> {',
					"  isIdentifier(node: ts.Node): node is ts.Identifier;",
					"}",
					"class TypeScriptAstNamedDeclarationAdapter implements TypeScriptAstNamedDeclarationAdapterProtocol {",
					"  isIdentifier(node: ts.Node): node is ts.Identifier {",
					"    return ts.isIdentifier(node);",
					"  }",
					"}",
					"class InvalidTypeScriptAstNamedDeclarationAdapter implements TypeScriptAstNamedDeclarationAdapterProtocol {",
					"  isIdentifier(node: ts.Node): node is ts.Identifier {",
					"    const other = node;",
					"    return ts.isIdentifier(other);",
					"  }",
					"}",
				].join("\n"),
			},
			(configuration, options, mode) =>
				LintRunConfiguration.prototype.lint_report.call(configuration, options, mode).report.violations,
		);
		const type_guard_findings = violations.filter(
			(violation) => violation.rule_id() === "typescript-type-guard" && violation.file() === "external-delegate.ts",
		);
		expect({
			direct_forwarding_allowed: type_guard_findings.some((finding) => finding.line() === 6),
			renamed_argument_rejected: type_guard_findings.some((finding) => finding.line() === 11),
		}).toEqual({
			direct_forwarding_allowed: false,
			renamed_argument_rejected: true,
		});
	});
});
