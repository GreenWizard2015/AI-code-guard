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

describe("Python test framework and structure", () => {
	test("uses unittest consistently and resolves imported base aliases", () => {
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
				"tests/test_pytest_one.py": "def test_one():\n    return True\n",
				"tests/test_pytest_two.py": "def test_two():\n    return True\n",
				"tests/test_unittest.py": [
					"import unittest",
					"class TestValue(unittest.TestCase):",
					"    def test_value(self):",
					"        self.assertTrue(True)",
				].join("\n"),
				"tests/test_alias_from.py": [
					"from unittest import TestCase as ImportedTestCase",
					"class TestImported(ImportedTestCase):",
					"    def test_value(self):",
					"        self.assertTrue(True)",
				].join("\n"),
				"tests/test_alias_module.py": [
					"import unittest as unit",
					"class TestImported(unit.TestCase):",
					"    def test_value(self):",
					"        self.assertTrue(True)",
				].join("\n"),
				"tests/test_unittest_with_fixture.py": [
					"import unittest",
					"import pytest",
					"@pytest.fixture(autouse=True)",
					"def setup_value():",
					"    return 'ready'",
					"class TestWithFixture(unittest.TestCase):",
					"    def test_value(self):",
					"        self.assertEqual(setup_value(), 'ready')",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const consistency_violations = violations.filter((item) => item.rule_id() === "python-test-framework-consistency");
		const inconsistent_files = new Map<string, number>();
		for (const violation of consistency_violations) {
			const file = violation.file();
			inconsistent_files.set(file, (inconsistent_files.get(file) ?? 0) + 1);
		}
		const consistency_counts = [...inconsistent_files.values()];
		expect({
			pytest_one: inconsistent_files.get("tests/test_pytest_one.py"),
			pytest_two: inconsistent_files.get("tests/test_pytest_two.py"),
			unittest_fixture: inconsistent_files.get("tests/test_unittest_with_fixture.py"),
			total: consistency_counts.reduce((sum, count) => sum + count, 0),
		}).toEqual({ pytest_one: 1, pytest_two: 1, unittest_fixture: 1, total: 3 });
		expect(violations.filter((item) => item.rule_id() === "python-test-class-inheritance")).toHaveLength(0);
	});

	test("requires each Python test class to inherit only from unittest.TestCase", () => {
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
				"tests/test_plain_class.py": ["class TestPlain:", "    def test_value(self):", "        return True"].join(
					"\n",
				),
				"tests/test_local_base.py": [
					"class Helper:",
					"    pass",
					"class TestLocal(Helper):",
					"    def test_value(self):",
					"        return True",
				].join("\n"),
				"tests/test_wrong_base.py": [
					"import unittest",
					"class TestWrong:",
					"    def test_value(self):",
					"        return True",
				].join("\n"),
				"tests/test_multiple_bases.py": [
					"import unittest",
					"class Helper:",
					"    pass",
					"class TestMultiple(unittest.TestCase, Helper):",
					"    def test_value(self):",
					"        self.assertTrue(True)",
				].join("\n"),
				"tests/test_dot_test.test.py": ["class TestDotFile:", "    def test_value(self):", "        return True"].join(
					"\n",
				),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const inheritance_violations = violations.filter((item) => item.rule_id() === "python-test-class-inheritance");
		const invalid_test_base_files = new Map<string, number>();
		for (const violation of inheritance_violations) {
			const file = violation.file();
			invalid_test_base_files.set(file, (invalid_test_base_files.get(file) ?? 0) + 1);
		}
		const inheritance_counts = [...invalid_test_base_files.values()];
		expect({
			dot_test: invalid_test_base_files.get("tests/test_dot_test.test.py"),
			local_base: invalid_test_base_files.get("tests/test_local_base.py"),
			multiple_bases: invalid_test_base_files.get("tests/test_multiple_bases.py"),
			plain_class: invalid_test_base_files.get("tests/test_plain_class.py"),
			wrong_base: invalid_test_base_files.get("tests/test_wrong_base.py"),
			total: inheritance_counts.reduce((sum, count) => sum + count, 0),
		}).toEqual({
			dot_test: 1,
			local_base: 1,
			multiple_bases: 1,
			plain_class: 1,
			wrong_base: 1,
			total: 5,
		});
	});

	test("resolves an imported TestCase alias after local rebinding", () => {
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
				"src/core/token.py": ["class Token:", "    def normalized(self):", '        return "ready"'].join("\n"),
				"tests/test_shadowed_testcase.py": [
					"from unittest import TestCase as BaseTestCase",
					"from src.core.token import Token",
					"class LocalCase:",
					"    pass",
					"BaseTestCase = LocalCase",
					"class TestToken(BaseTestCase):",
					"    def test_normalized(self):",
					'        assert Token().normalized() == "ready"',
					"    def test_repeat(self):",
					'        assert Token().normalized() == "ready"',
				].join("\n"),
				"tests/test_unittest_reference.py": [
					"import unittest",
					"class TestReference(unittest.TestCase):",
					"    def test_reference(self):",
					"        self.assertTrue(True)",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.filter(
				(item) =>
					item.file() === "tests/test_shadowed_testcase.py" && item.rule_id() === "python-test-class-inheritance",
			),
		).toHaveLength(1);
		expect(
			violations.filter(
				(item) =>
					item.file() === "tests/test_shadowed_testcase.py" && item.rule_id() === "python-test-framework-consistency",
			),
		).toHaveLength(1);
	});

	test("rejects direct, aliased, and reflected self.subTest usage", () => {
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
				"tests/test_subtests.py": [
					"import unittest",
					"class TestValues(unittest.TestCase):",
					"    def test_direct(self):",
					"        with self.subTest(value=1):",
					"            self.assertEqual(1, 1)",
					"        self.assertTrue(True)",
					"    def test_aliased(self):",
					"        check = self.subTest",
					"        with check(value=2):",
					"            self.assertEqual(2, 2)",
					"        self.assertTrue(True)",
					"    def test_reflected(self):",
					'        with getattr(self, "subTest")(value=3):',
					"            self.assertEqual(3, 3)",
					"        self.assertTrue(True)",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const subtest_violations = violations.filter((item) => item.rule_id() === "python-test-subtest");
		expect({
			count: subtest_violations.length,
			direct_subtest: subtest_violations.some((item) => item.line() === 4),
			aliased_subtest: subtest_violations.some((item) => item.line() === 9),
			reflected_subtest: subtest_violations.some((item) => item.line() === 13),
			parameterized_hint: subtest_violations.every((item) => item.hint().includes("parameterized.expand")),
		}).toEqual({
			count: 3,
			direct_subtest: true,
			aliased_subtest: true,
			reflected_subtest: true,
			parameterized_hint: true,
		});
	});

	test("counts parameterized.expand rows as unittest test cases", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const rows = Array.from({ length: 16 }, (_, index) => `        (${index},),`).join("\n");
		const small_rows = ["        (1,),", "        (2,),"];
		const minimum_suite_lines = [
			"import unittest",
			"from parameterized import parameterized",
			"class TestValues(unittest.TestCase):",
			"    @parameterized.expand([",
			...small_rows,
			"    ])",
			"    def test_value(self, value):",
			"        self.assertEqual(value, value)",
		];
		const minimum_suite = minimum_suite_lines.join("\n");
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
				"tests/test_parameterized.py": [
					"import unittest",
					"from parameterized import parameterized",
					"class TestValues(unittest.TestCase):",
					"    @parameterized.expand([",
					rows,
					"    ])",
					"    def test_value(self, value):",
					"        self.assertEqual(value, value)",
				].join("\n"),
				"tests/test_parameterized_minimum.py": minimum_suite,
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const count_violation = violations.find((item) => item.rule_id() === "test-max-count");
		let maximum_message = "";
		if (count_violation !== undefined) {
			maximum_message = count_violation.message();
		}

		expect({
			maximum: maximum_message,
			small_suite_minimum: violations.some(
				(item) => item.rule_id() === "test-min-count" && item.file() === "tests/test_parameterized_minimum.py",
			),
		}).toEqual({ maximum: expect.stringContaining("found 16"), small_suite_minimum: false });
	});
});
