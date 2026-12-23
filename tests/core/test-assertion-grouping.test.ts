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
import { COMPLEX_ASSERTION_FILES } from "tests/bridge/ts/core/constants";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("assertion grouping in project tests", () => {
	test("groups related Jest expectations and suggests splitting oversized Jest tests", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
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
				"tests/result.test.ts": [
					"describe('result', () => {",
					"  test('many fields', () => {",
					"    const check = expect;",
					'    check(result.name).toBe("Service");',
					'    check(result.base).toEqual(["Record"]);',
					'    check(result.visibility).toBe("private");',
					"  });",
					"  test('one field', () => {",
					'    expect(result.name).toBe("Service");',
					"  });",
					"});",
				].join("\n"),
				...Object.fromEntries(Object.entries(COMPLEX_ASSERTION_FILES).filter(([file]) => file.endsWith(".ts"))),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(violations.filter((item) => item.rule_id() === "test-assertion-grouping")).toHaveLength(2);
		expect(violations.filter((item) => item.rule_id() === "test-too-many-assertions")).toHaveLength(1);
	});

	test("groups related unittest assertions and identifies unsafe assertion aliases", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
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
				"tests/result_test.py": [
					"import unittest",
					"class TestResult(unittest.TestCase):",
					"    def test_fields(self):",
					'        self.assertEqual(result["name"], "Service")',
					'        self.assertEqual(result["base"], ["Record"])',
					'        self.assertEqual(result["visibility"], "private")',
					"    def test_aliased_fields(self):",
					"        check_true, *ignored = (self.assertTrue, None, None)",
					"        check_equal, *ignored = (self.assertEqual, None, None)",
					"        check_true(True)",
					"        check_equal(1, 1)",
					"        self.assertIsNotNone(object())",
					"    def test_one_field(self):",
					'        self.assertEqual(result["name"], "Service")',
				].join("\n"),
				"tests/indexed_assertion_test.py": [
					"import unittest",
					"class TestResult(unittest.TestCase):",
					"    def test_fields(self):",
					"        checks = (self.assertTrue, self.assertEqual)",
					"        checks[0](True)",
					"        checks[1](1, 1)",
					"        self.assertIsNotNone(object())",
				].join("\n"),
				"tests/destructured_assertion_test.py": [
					"import unittest",
					"class TestResult(unittest.TestCase):",
					"    def test_fields(self):",
					'        checks = {"equal": self.assertEqual}',
					'        check, ignored = (checks["equal"], None)',
					"        check(1, 1)",
					"        self.assertIsNotNone(object())",
				].join("\n"),
				"tests/dynamic_assertion_key_test.py": [
					"import unittest",
					"class TestResult(unittest.TestCase):",
					"    def test_fields(self):",
					'        checks = {"assert_true": self.assertTrue}',
					'        method_name = "assert_true"',
					"        checks[method_name](True)",
					"        self.assertIsNotNone(object())",
				].join("\n"),
				...Object.fromEntries(Object.entries(COMPLEX_ASSERTION_FILES).filter(([file]) => file.endsWith(".py"))),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect({
			grouping: violations.filter((item) => item.rule_id() === "test-assertion-grouping").length,
			unsafe_aliases: violations.filter((item) => item.rule_id() === "python-test-assertion-alias").length,
			complexity: violations.filter((item) => item.rule_id() === "test-too-many-assertions").length,
		}).toEqual({ grouping: 4, unsafe_aliases: 4, complexity: 1 });
	});
});
