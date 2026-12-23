import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { LintReportMode } from "src/lint_execution_types";
import { RULE_IDS } from "src/linting/constants";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PROJECT_ROOT } from "tests/core/constants";
import { InMemoryLintProject } from "tests/core/lint-run-configuration-project";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";

describe("hidden test operations policy", () => {
	test("rejects module state and helper functions while allowing local test values", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"tests/test_hidden_module_operations.py": [
					"shared_state = {}",
					"",
					"def helper_function():",
					"    return True",
					"",
					"def test_local_values_are_allowed():",
					"    local_state = {}",
					"    assert not local_state",
				].join("\n"),
				"tests/python-bridge/python_reference_test_support.py": [
					"shared_state = {}",
					"",
					"def helper_function():",
					"    return True",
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
			.report.violations.filter((item) => item.rule_id() === RULE_IDS.test_hidden_operations)
			.map((item) => ({ file: item.file(), line: item.line() }));
		configuration.close_worker_session();

		expect(violations).toEqual([
			{ file: "tests/test_hidden_module_operations.py", line: 1 },
			{ file: "tests/test_hidden_module_operations.py", line: 3 },
		]);
	});

	test("rejects class state and helper methods while allowing TestCase classes and test methods", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"tests/test_hidden_class_operations.py": [
					"import unittest",
					"",
					"class TestSharedState(unittest.TestCase):",
					"    shared_state = {}",
					"    def helper_method(self):",
					"        return True",
					"",
					"    def test_local_values_are_allowed(self):",
					"        local_state = {}",
					"        self.assertFalse(local_state)",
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
			.report.violations.filter((item) => item.rule_id() === RULE_IDS.test_hidden_operations)
			.map((item) => ({ file: item.file(), line: item.line() }));
		configuration.close_worker_session();

		expect(violations).toEqual([
			{ file: "tests/test_hidden_class_operations.py", line: 4 },
			{ file: "tests/test_hidden_class_operations.py", line: 5 },
		]);
	});

	test("keeps pytest fixtures and lifecycle hooks banned but allows parameterized tests", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"tests/test_hidden_parameterized_operations.py": [
					"import pytest",
					"",
					"@pytest.fixture",
					"def fixture_value():",
					"    return 'ready'",
					"",
					"def setUpModule():",
					"    return None",
					"",
					"@pytest.mark.parametrize('value', ['ready'])",
					"def test_parameterized(value):",
					"    local_value = value",
					"    assert local_value == 'ready'",
					"",
					"@expand",
					"def test_expanded(value):",
					"    assert value == 'ready'",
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
			.report.violations.filter((item) => item.rule_id() === RULE_IDS.test_hidden_operations)
			.map((item) => ({ file: item.file(), line: item.line() }));
		configuration.close_worker_session();

		expect(violations).toEqual([
			{ file: "tests/test_hidden_parameterized_operations.py", line: 4 },
			{ file: "tests/test_hidden_parameterized_operations.py", line: 7 },
		]);
	});
});
