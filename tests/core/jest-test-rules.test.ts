import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("Jest assertion and structure rules", () => {
	test("allows it inside describe and reports module-level test and it cases", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const violations = fixture.with_lint_request(
			configuration,
			{
				"tests/case-placement.test.ts": [
					"it('module-level it', () => { expect(true).toBe(true); });",
					"test('module-level test', () => { expect(true).toBe(true); });",
					"describe('suite', () => {",
					"  it('nested it', () => { expect(true).toBe(true); });",
					"  test('nested test', () => { expect(true).toBe(true); });",
					"});",
					"describe('nested suite', () => {",
					"  it.each([[true]])('nested data case', (value) => { expect(value).toBe(true); });",
					"});",
					"describe('test data suite', () => {",
					"  test.each([[true]])('nested data case', (value) => { expect(value).toBe(true); });",
					"});",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(
			violations.filter((item) => item.rule_id() === "typescript-jest-test-in-describe").map((item) => item.line()),
		).toEqual([1, 2]);
		expect(violations.filter((item) => item.rule_id() === "assertion-outside-test")).toEqual([]);
	});

	test("reports mixed-module for every module-level declaration kind beside Jest tests", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const declarations = [
			"class FixtureClass {}",
			"function fixture_function(): void {}",
			"const fixture_value = true;",
			"type FixtureType = string;",
			"interface FixtureContract {}",
			"enum FixtureState { Ready }",
			"namespace FixtureNamespace {}",
		];
		const mixed_test_files = Object.fromEntries(
			declarations.map((declaration, index) => [
				`tests/mixed-entity-${index}.test.ts`,
				[
					declaration,
					"describe('subject', () => {",
					"  test('works', () => {",
					"    const local_value = true;",
					"    expect(local_value).toBe(true);",
					"  });",
					"});",
				].join("\n"),
			]),
		);
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				...mixed_test_files,
				"tests/imports-only.test.ts": [
					"import { describe, expect, test } from '@jest/globals';",
					"describe('subject', () => { test('works', () => { expect(true).toBe(true); }); });",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const mixed_module_violations = violations.filter((item) => item.rule_id() === "mixed-module");
		expect(mixed_module_violations.map((item) => item.file())).toEqual(
			declarations.map((_, index) => `tests/mixed-entity-${index}.test.ts`),
		);
	});

	test("requires direct, final assertions and rejects nested suites", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"tests/nested-expect.test.ts": [
					"describe('nested expect', () => {",
					"  test('nested assertion', () => {",
					"    run(() => { expect(true).toBe(true); });",
					"  });",
					"});",
				].join("\n"),
				"tests/direct-expect.test.ts": [
					"describe('direct expect', () => {",
					"  test('direct assertion', () => {",
					"    expect(true).toBe(true);",
					"    (expect)(true).toBe(true);",
					"    const check = expect;",
					"    check(true).toBe(true);",
					"  });",
					"});",
				].join("\n"),
				"tests/conditional-expect.test.ts":
					"describe('condition', () => { test('result', () => { expect(true).toBe(true); if (true) { expect(false).toBe(false); } }); });",
				"tests/expect-alias-ending.test.ts": [
					"describe('suite', () => {",
					"  test('case', () => {",
					"    const check = expect;",
					"    check(1).toBe(1);",
					"    do_cleanup();",
					"  });",
					"  test('second', () => { expect(1).toBe(1); });",
					"});",
				].join("\n"),
				"tests/parenthesized-expect-ending.test.ts": [
					"describe('suite', () => {",
					"  test('case', () => {",
					"    (expect)(1).toBe(1);",
					"    do_cleanup();",
					"  });",
					"  test('second', () => { expect(1).toBe(1); });",
					"});",
				].join("\n"),
				"tests/parenthesized-describe.test.ts": [
					"describe('root', () => {",
					"  (describe)('nested', () => {",
					"    test('value', () => { expect(true).toBe(true); });",
					"  });",
					"  const nested_alias = describe;",
					"  nested_alias('nested alias', () => { test('alias value', () => { expect(true).toBe(true); }); });",
					"});",
				].join("\n"),
				"tests/test-alias.test.ts": [
					"describe('suite', () => {",
					"  const check = test;",
					"  check('one', () => { const value_only = value; });",
					"});",
				].join("\n"),
				"tests/data-driven.test.ts": [
					"describe.each([[1]])('suite', () => {",
					"  test('missing assertion', () => { const value = 1; void value; });",
					"});",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect({
			missing_direct_expect: violations.filter((item) => item.rule_id() === "typescript-jest-test-expect").length,
			unfinished_assertions: violations.filter((item) => item.rule_id() === "typescript-jest-test-ending").length,
			nested_suites: violations.filter((item) => item.rule_id() === "typescript-jest-nested-describe").length,
		}).toEqual({ missing_direct_expect: 3, unfinished_assertions: 6, nested_suites: 2 });
	});

	test("applies file, suite, and modifier rules to every Jest test file", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const modifier_test_lines = [
			"describe.only('suite', () => {",
			Array.from(
				{ length: 16 },
				(_, index) => `  test.only('case ${index}', () => { expect(true).toBe(true); });`,
			).join("\n"),
			"});",
		];
		const modifier_test_source = modifier_test_lines.join("\n");
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"tests/spec-file.spec.ts": [
					"describe('spec file', () => {",
					"  test('only case', () => { expect(true).toBe(true); });",
					"});",
				].join("\n"),
				"tests/modifiers.test.ts": modifier_test_source,
				"tests/computed-modifiers.test.ts": [
					'describe["skip"]("suite", () => {',
					"  test('case', () => {",
					"    expect(true).toBe(true);",
					"    do_cleanup();",
					"  });",
					"});",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect({
			minimum: violations.filter((item) => item.rule_id() === "test-min-count").length,
			maximum: violations.filter((item) => item.rule_id() === "test-max-count").length,
			ending: violations.filter((item) => item.rule_id() === "typescript-jest-test-ending").length,
		}).toEqual({ minimum: 2, maximum: 1, ending: 1 });
	});

	test("counts every static test.each row as a test case", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const rows = Array.from({ length: 16 }, (_, index) => `    { value: ${index} },`).join("\n");
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"tests/parameterized.test.ts": [
					"describe('parameterized', () => {",
					"  type ParameterizedCase = { value: number };",
					"  test.each<ParameterizedCase>([",
					rows,
					"  ])('case $value', ({ value }) => { expect(value).toBeDefined(); });",
					"});",
				].join("\n"),
				"tests/parameterized-minimum.test.ts": [
					"describe('parameterized minimum', () => {",
					"  type ParameterizedCase = { value: number };",
					"  test.each<ParameterizedCase>([{ value: 1 }, { value: 2 }])('case $value', ({ value }) => {",
					"    expect(value).toBeDefined();",
					"  });",
					"});",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const count_violation = violations.find((item) => item.rule_id() === "test-max-count");
		let maximum_message = "";
		if (count_violation !== undefined) {
			maximum_message = count_violation.message();
		}

		expect(maximum_message).toContain("found 16");
		expect(
			violations.some(
				(item) => item.rule_id() === "test-min-count" && item.file() === "tests/parameterized-minimum.test.ts",
			),
		).toBe(false);
	});
});
