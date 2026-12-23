import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { LintReportMode } from "src/lint_execution_types";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PROJECT_ROOT } from "tests/core/constants";
import { InMemoryLintProject } from "tests/core/lint-run-configuration-project";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";

describe("Python E2E import attribution", () => {
	test("does not attribute with and match bindings to imported modules", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"tests/domain/e2e/test_pattern_bindings.py": [
					"import unittest",
					"from contextlib import nullcontext",
					"from socket import socket as connection",
					"class TestPatternBindings(unittest.TestCase):",
					"    def test_with_binding(self):",
					"        with nullcontext(None) as connection:",
					"            self.assertIsNone(connection)",
					"    def test_match_binding(self):",
					"        match {'connection': None}:",
					"            case {'connection': connection}:",
					"                self.assertIsNone(connection)",
				].join("\n"),
			},
			new InMemoryFileIO(),
			project_context_adapters_1,
		);
		project.initialize_sources();
		const configuration = new LintRunConfiguration({
			source_io: project._source_io,
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const violations = configuration
			.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT)
			.report.violations.filter((item) => item.rule_id() === "e2e-without-integration-import")
			.map((item) => ({ file: item.file(), line: item.line() }));
		configuration.close_worker_session();

		expect(violations).toEqual([
			{ file: "tests/domain/e2e/test_pattern_bindings.py", line: 5 },
			{ file: "tests/domain/e2e/test_pattern_bindings.py", line: 8 },
		]);
	});

	test("does not attribute match star captures to imported modules", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"tests/domain/e2e/test_match_star_binding.py": [
					"from socket import socket as connection",
					"def test_match_star_binding():",
					"    match [None]:",
					"        case [*connection]:",
					"            assert connection == []",
				].join("\n"),
			},
			new InMemoryFileIO(),
			project_context_adapters_1,
		);
		project.initialize_sources();
		const configuration = new LintRunConfiguration({
			source_io: project._source_io,
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const violations = configuration
			.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT)
			.report.violations.filter((item) => item.rule_id() === "e2e-without-integration-import")
			.map((item) => ({ file: item.file(), line: item.line() }));
		configuration.close_worker_session();

		expect(violations).toEqual([{ file: "tests/domain/e2e/test_match_star_binding.py", line: 2 }]);
	});

	test("recognizes unittest test prefixes and inherited setup methods", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"tests/domain/e2e/test_unittest_inheritance.py": [
					"import socket",
					"import unittest",
					"from implementation.json_value_view import JsonValueView",
					"class SocketSetup(unittest.TestCase):",
					"    def setUp(self):",
					"        self.socket_factory = socket.socket",
					"class TestInheritedSocketSetup(SocketSetup):",
					"    def test_setup_created_socket_factory(self):",
					"        self.assertIsNotNone(self.socket_factory)",
					"class TestPlain(unittest.TestCase):",
					"    def testConnection(self):",
					"        value = JsonValueView()",
					"        value.read('ready')",
					"        self.assertEqual(value.text(), 'ready')",
				].join("\n"),
			},
			new InMemoryFileIO(),
			project_context_adapters_1,
		);
		project.initialize_sources();
		const configuration = new LintRunConfiguration({
			source_io: project._source_io,
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const violations = configuration
			.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT)
			.report.violations.filter((item) => item.rule_id() === "e2e-without-integration-import")
			.map((item) => ({ file: item.file(), line: item.line() }));
		configuration.close_worker_session();

		expect(violations).toEqual([{ file: "tests/domain/e2e/test_unittest_inheritance.py", line: 11 }]);
	});

	test("recognizes module-level pytest functions with the default test prefix", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"tests/domain/e2e/test_module_test_prefix.py": [
					"import socket",
					"from implementation.json_value_view import JsonValueView",
					"def testConnection():",
					"    value = JsonValueView()",
					"    value.read('ready')",
					"    assert value.text() == 'ready'",
				].join("\n"),
			},
			new InMemoryFileIO(),
			project_context_adapters_1,
		);
		project.initialize_sources();
		const configuration = new LintRunConfiguration({
			source_io: project._source_io,
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const violations = configuration
			.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT)
			.report.violations.filter((item) => item.rule_id() === "e2e-without-integration-import")
			.map((item) => ({ file: item.file(), line: item.line() }));
		configuration.close_worker_session();

		expect(violations).toEqual([{ file: "tests/domain/e2e/test_module_test_prefix.py", line: 3 }]);
	});

	test("keeps e2e scope when a nested tests directory follows e2e", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"tests/domain/e2e/tests/test_nested_path_scope.py": [
					"import unittest",
					"class TestNestedPathScope(unittest.TestCase):",
					"    def test_plain_value(self):",
					"        self.assertEqual('ready'.upper(), 'READY')",
				].join("\n"),
			},
			new InMemoryFileIO(),
			project_context_adapters_1,
		);
		project.initialize_sources();
		const configuration = new LintRunConfiguration({
			source_io: project._source_io,
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const violations = configuration
			.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT)
			.report.violations.filter((item) => item.rule_id() === "e2e-without-integration-import")
			.map((item) => ({ file: item.file(), line: item.line() }));
		configuration.close_worker_session();

		expect(violations).toEqual([{ file: "tests/domain/e2e/tests/test_nested_path_scope.py", line: 3 }]);
	});
});
