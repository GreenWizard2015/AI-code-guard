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

describe("duplicate test setup analysis", () => {
	test("normalizes annotated and plain Python setup assignments", () => {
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
				"duplicate_setup_test.py": [
					"import unittest",
					"class TestQueueSetup(unittest.TestCase):",
					"    def test_repeats_setup(self) -> None:",
					"        queue: list[str] = []",
					"        queue = []",
					"        self.assertEqual(queue, [])",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "test-duplicate-setup")).toHaveLength(1);
	});

	test("reports adjacent duplicate setup in Jest and unittest methods", () => {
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
				"duplicate.test.ts": [
					'describe("records", () => {',
					'test("loads", () => {',
					"  reset_store();",
					"  reset_store();",
					"  expect(load_record()).toEqual(record);",
					"});",
					'test("other", () => {',
					"  reset_store();",
					"  reset_store();",
					"  expect(load_record()).toEqual(record);",
					"});",
					"});",
				].join("\n"),
				"duplicate_test.py": [
					"import unittest",
					"class SetupTests(unittest.TestCase):",
					"    def test_loads(self) -> None:",
					"        reset_store()",
					"        reset_store()",
					"        self.assertEqual(load_record(), record)",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(violations.filter((item) => item.rule_id() === "test-duplicate-setup")).toHaveLength(3);
	});

	test("ignores separated, nested, and assertion setup calls as well as string contents", () => {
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
				"non-adjacent.test.ts": [
					'describe("records", () => {',
					'test("loads", () => {',
					"  reset_store();",
					"  load_record();",
					"  reset_store();",
					"  if (enabled) { reset_store(); reset_store(); }",
					"  expect(load_record()).toEqual(record);",
					"});",
					'test("other", () => {',
					"  expect(load_record()).toEqual(record);",
					"  reset_store();",
					"  reset_store();",
					"});",
					"});",
				].join("\n"),
				"non-adjacent_test.py": [
					"import unittest",
					"class SetupTests(unittest.TestCase):",
					"    def test_loads(self) -> None:",
					"        reset_store()",
					"        load_record()",
					"        reset_store()",
					"        self.assertEqual(load_record(), record)",
				].join("\n"),
				"tests/literal-setup.test.ts": [
					"describe('records', () => {",
					"\ttest('loads', () => {",
					"\t\tseed('a b');",
					"\t\tseed('ab');",
					"\t\texpect(load_record()).toEqual(record);",
					"\t});",
					"});",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(violations.filter((item) => item.rule_id() === "test-duplicate-setup")).toHaveLength(0);
	});
});
