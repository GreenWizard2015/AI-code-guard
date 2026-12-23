import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import "src/rules/typescript/syntax-rules/types/rest_union/rest_union_rule";
import "src/rules/typescript/syntax-rules/runtime/type_script_basic_rules";
import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { TestFixture } from "tests/core/test-fixture";

describe("coding-lint type boundary rules", () => {
	test("keeps imported TypeScript interfaces out of the concrete project class boundary", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"typescript_runtime_protocols.ts": [
					"export interface TypeScriptTypeNameLookupContract {",
					"  contains(name: string): boolean;",
					"}",
				].join("\n"),
				"object_literal_return_rules.ts": [
					"import type { TypeScriptTypeNameLookupContract } from './typescript_runtime_protocols';",
					"type ObjectReturnAnalysis = {",
					"  contract_names: TypeScriptTypeNameLookupContract;",
					"};",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "project-type-boundary")).toEqual([]);
	});

	test("requires a class contract for primitive unions at boundaries", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"bridge-result.ts": "type BridgeResult = { stderr: Buffer | string; };",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.map((item) => ({ rule_id: item.rule_id(), scope_category: item.scope_category() })),
		).toContainEqual({
			rule_id: "composite-state-type",
			scope_category: "project",
		});
	});

	test("rejects fields typed as nullish values", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"nullish-fields.ts": [
					"type NullishFields = {",
					"  missing: null;",
					"  absent: undefined;",
					"  impossible: never;",
					"  opaque: unknown;",
					"  unchecked: any;",
					"};",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const nullable_locations = violations
			.filter((item) => item.rule_id() === "nullable-domain-type")
			.map((item) => `${item.file()}:${item.line()}`);
		expect({
			count: nullable_locations.length,
			locations: Object.fromEntries(nullable_locations.map((location) => [location, true])),
		}).toEqual({
			count: 5,
			locations: {
				"nullish-fields.ts:2": true,
				"nullish-fields.ts:3": true,
				"nullish-fields.ts:4": true,
				"nullish-fields.ts:5": true,
				"nullish-fields.ts:6": true,
			},
		});
	});

	test("rejects unbounded TypeScript and Python types at source and markdown boundaries", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"unbounded.ts": [
					"type Unbounded = { value: unknown; fallback: any; };",
					"function read(value: unknown): any { return value; }",
				].join("\n"),
				"unbounded.py": [
					"from typing import Any",
					"class Reader:",
					"    value: Any",
					"    def read(self, value: Any) -> Any:",
					"        return value",
				].join("\n"),
				"markdown-boundaries.ts": [
					"type Boundary = { value: unknown; payload: Record<string, object>; };",
					"const module_value: any = {};",
					"class Reader {",
					"  public field: object;",
					"  public read(value: any): object {",
					"    const local: unknown = value;",
					"    return local;",
					"  }",
					"}",
				].join("\n"),
				"markdown-boundaries.py": [
					"from typing import Any",
					"bridge_result: dict[str, Any] = {}",
					"class Reader:",
					"    field: object",
					"    def read(self, value: Any) -> object:",
					"        local: Any = value",
					"        return value",
					"schema: TypeAlias = dict[str, Any]",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const unbounded = violations.filter((item) => item.rule_id() === "unbounded-type");
		/** Responsibilities: _unbounded type location counts_. **/
		const location_counts = (locations: readonly string[]): Map<string, number> => {
			const counts = new Map<string, number>();
			for (const location of locations) {
				counts.set(location, (counts.get(location) ?? 0) + 1);
			}
			return counts;
		};
		expect({
			unbounded_source: location_counts(
				unbounded
					.filter((item) => item.file().startsWith("unbounded."))
					.map((item) => `${item.file()}:${item.line()}`)
					.sort(),
			),
			markdown_typescript: location_counts(
				unbounded
					.filter((item) => item.file() === "markdown-boundaries.ts")
					.map((item) => `${item.file()}:${item.line()}`)
					.sort(),
			),
			markdown_python: location_counts(
				unbounded
					.filter((item) => item.file() === "markdown-boundaries.py")
					.map((item) => `${item.file()}:${item.line()}`)
					.sort(),
			),
			local_unknown_allowed: unbounded.some(
				(item) => item.file().startsWith("markdown-boundaries.") && item.line() === 6,
			),
		}).toEqual({
			unbounded_source: new Map(
				Object.entries({
					"unbounded.py:3": 1,
					"unbounded.py:4": 2,
					"unbounded.ts:1": 2,
					"unbounded.ts:2": 2,
				}),
			),
			markdown_typescript: new Map(
				Object.entries({
					"markdown-boundaries.ts:1": 2,
					"markdown-boundaries.ts:2": 1,
					"markdown-boundaries.ts:4": 1,
					"markdown-boundaries.ts:5": 2,
				}),
			),
			markdown_python: new Map(
				Object.entries({
					"markdown-boundaries.py:2": 1,
					"markdown-boundaries.py:4": 1,
					"markdown-boundaries.py:5": 2,
					"markdown-boundaries.py:8": 1,
				}),
			),
			local_unknown_allowed: false,
		});
	});

	test("rejects undefined checks for required fields", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"required-field-check.ts": [
					"type Parsed = { attribute_accesses: string[] };",
					"function has_attributes(parsed: Parsed): boolean {",
					"  return parsed.attribute_accesses === undefined;",
					"}",
				].join("\n"),
				"optional-field-access.ts": [
					"type Parsed = { attribute_accesses: string[] };",
					"function has_attributes(parsed: Parsed): boolean {",
					"  return parsed?.attribute_accesses.length > 0 && (parsed)?.attribute_accesses.length > 0;",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const unnecessary_checks = violations.filter((item) => item.rule_id() === "unnecessary-undefined-check");
		const unnecessary_check_locations = unnecessary_checks.map((item) => `${item.file()}:${item.line()}`);
		expect({
			optional_field_checks: unnecessary_check_locations.filter((location) => location === "optional-field-access.ts:3")
				.length,
			required_field_check: unnecessary_check_locations.filter((location) => location === "required-field-check.ts:3")
				.length,
		}).toEqual({ optional_field_checks: 2, required_field_check: 1 });
	});

	test("allows type predicates at AdapterProtocol boundaries only", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"adapter-type-guards.ts": [
					'import ts from "typescript";',
					"interface SyntaxNodeAdapterProtocol {",
					"  is_class_declaration(node: ts.Node): node is ts.ClassDeclaration;",
					"  is_array_literal(node: ts.Node): node is ts.ArrayLiteralExpression;",
					"  is_project_node(node: ts.Node): node is ts.ClassDeclaration;",
					"}",
					"class SyntaxNodeAdapter implements SyntaxNodeAdapterProtocol {",
					"  is_class_declaration(node: ts.Node): node is ts.ClassDeclaration {",
					"    return ts.isClassDeclaration(node);",
					"  }",
					"  is_array_literal(node: ts.Node): node is ts.ArrayLiteralExpression {",
					"    const is_array = ts.isArrayLiteralExpression(node);",
					"    return is_array;",
					"  }",
					"  is_project_node(node: ts.Node): node is ts.ClassDeclaration {",
					"    const is_class = ts.isClassDeclaration(node);",
					"    return is_class;",
					"  }",
					"}",
					"function is_user_class(node: ts.Node): node is ts.ClassDeclaration {",
					"  return ts.isClassDeclaration(node);",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const locations = violations
			.filter((item) => item.rule_id() === "typescript-type-guard")
			.map((item) => `${item.file()}:${item.line()}`)
			.sort();
		expect({ first: locations[0], second: locations[1], third: locations[2] }).toEqual({
			first: "adapter-type-guards.ts:11",
			second: "adapter-type-guards.ts:15",
			third: "adapter-type-guards.ts:20",
		});
	});

	test("exempts repeated AST node parameters only within AdapterProtocol methods", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"adapter-shared-parameters.ts": [
					'import ts from "typescript";',
					"interface NodePredicateAdapterProtocol {",
					"  is_class_declaration(node: ts.Node): node is ts.ClassDeclaration;",
					"  is_arrow_function(node: ts.Node): node is ts.ArrowFunction;",
					"  is_function_declaration(node: ts.Node): node is ts.FunctionDeclaration;",
					"}",
					"class NodePredicateAdapter implements NodePredicateAdapterProtocol {",
					"  is_class_declaration(node: ts.Node): node is ts.ClassDeclaration { return ts.isClassDeclaration(node); }",
					"  is_arrow_function(node: ts.Node): node is ts.ArrowFunction { return ts.isArrowFunction(node); }",
					"  is_function_declaration(node: ts.Node): node is ts.FunctionDeclaration { return ts.isFunctionDeclaration(node); }",
					"}",
					"class OrdinaryNodeReader {",
					"  read_class(node: ts.Node): number { return node.kind; }",
					"  read_arrow(node: ts.Node): number { return node.kind; }",
					"  read_function(node: ts.Node): number { return node.kind; }",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.filter((item) => item.rule_id() === "shared-parameter").map((item) => `${item.file()}:${item.line()}`),
		).toEqual(["adapter-shared-parameters.ts:13"]);
	});

	test("rejects type predicates declared inside callable type aliases", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"callback-predicate.ts": [
					"type User = { identifier: string };",
					"type CallableUserPredicate = (candidate: unknown) => candidate is User;",
					"class UserReader {",
					"  private readonly _is_user: CallableUserPredicate;",
					"  public constructor(is_user: CallableUserPredicate) { this._is_user = is_user; }",
					"  public read(candidate: unknown): User | undefined {",
					"    if (this._is_user(candidate)) { return candidate; }",
					"    return undefined;",
					"  }",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "typescript-type-guard")).toHaveLength(1);
	});
});
