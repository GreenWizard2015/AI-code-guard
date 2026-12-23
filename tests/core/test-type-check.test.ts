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
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("test-type-check", () => {
	test("reports runtime type probes in Python and TypeScript tests even beside behavior assertions", () => {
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
				reporting_root: process.cwd(),
			}),
			{
				"tests/service.test.ts": [
					'describe("service", () => {',
					'test("checks its result", () => {',
					"  const result = service.run();",
					"  expect(result.value).toBe(3);",
					"  expect(result).toBeInstanceOf(Success);",
					'  if (typeof result === "object") { expect(result.value).toBe(3); }',
					"  expect({ result }).toEqual({ result: expect.any(Success) });",
					"});",
					'test("checks an array", () => {',
					"  expect(Array.isArray(service.items())).toBe(true);",
					"  expect(service.items()).toEqual([]);",
					"});",
					"});",
				].join("\n"),
				"tests/service_test.py": [
					"import unittest",
					"",
					"class ServiceTests(unittest.TestCase):",
					"    def test_result(self) -> None:",
					"        result = Service().run()",
					"        self.assertEqual(result.value, 3)",
					"        self.assertIsInstance(result, Success)",
					"        self.assertTrue(isinstance(result, Success))",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const expected_type_check_locations = [
			["tests/service.test.ts", 5],
			["tests/service.test.ts", 6],
			["tests/service.test.ts", 7],
			["tests/service.test.ts", 10],
			["tests/service_test.py", 7],
			["tests/service_test.py", 8],
		] as const;
		expect(
			violations.filter((item) => item.rule_id() === "test-type-check").map((item) => [item.file(), item.line()]),
		).toEqual(expected_type_check_locations);
	});
	test("reports Python type inspection and class-pattern matching", () => {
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
				reporting_root: process.cwd(),
			}),
			{
				"tests/result_test.py": [
					"import unittest",
					"class ResultTests(unittest.TestCase):",
					"    def test_success(self) -> None:",
					"        result = Service().run()",
					"        if type(result) is Success:",
					"            self.assertEqual(result.value, 3)",
					"        match result:",
					"            case Success():",
					"                self.assertEqual(result.value, 3)",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "test-type-check").map((item) => item.line())).toEqual([
			5, 8,
		]);
	});

	test("checks test setup helpers but ignores annotations and similarly named production helpers", () => {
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
				reporting_root: process.cwd(),
			}),
			{
				"src/support/helpers.py": ["def test_callable_name(value):", "    return isinstance(value, Callable)"].join(
					"\n",
				),
				"tests/result.test.ts": [
					"const success = { value: 3 };",
					"type SuccessValue = typeof success;",
					'test("checks the returned value", () => {',
					"  const result: SuccessValue = service.run();",
					"  expect(result.value).toBe(3);",
					"});",
				].join("\n"),
				"tests/result_test.py": [
					"import unittest",
					"class ResultTests(unittest.TestCase):",
					"    def test_value(self) -> None:",
					"        result: Success = Service().run()",
					"        self.assertEqual(result.value, 3)",
				].join("\n"),
				"tests/service_helper_test.py": [
					"import unittest",
					"class ServiceTests(unittest.TestCase):",
					"    def setUp(self):",
					"        self.value = Service().run()",
					"        isinstance(self.value, Success)",
					"    def value_type(self):",
					"        return type(self.value)",
					"    def test_value(self):",
					"        self.assertEqual(self.value.value, 3)",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.filter((item) => item.rule_id() === "test-type-check").map((item) => [item.file(), item.line()]),
		).toEqual([
			["tests/service_helper_test.py", 5],
			["tests/service_helper_test.py", 7],
		]);
	});
});
