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
import { InMemoryLintProject } from "tests/core/lint-run-configuration-project";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";

describe("Python E2E fixture scope policy", () => {
	test("attributes module-level pytest fixtures to only the test that requests them", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"tests/domain/e2e/test_fixture_scope.py": [
					"import pytest",
					"import os",
					"@pytest.fixture",
					"def process_client():",
					"    import subprocess",
					"    return subprocess.run(['true'], check=True)",
					"def test_uses_process_fixture(process_client):",
					"    assert process_client.returncode == 0",
					"def test_plain_value():",
					"    assert 'ready'.upper() == 'READY'",
					"def test_shadows_module_import():",
					"    os = 'local value'",
					"    assert os == 'local value'",
					"",
				].join("\n"),
				"tests/domain/e2e/test_autouse_fixture.py": [
					"import pytest",
					"@pytest.fixture(autouse=True)",
					"def temporary_workspace():",
					"    import tempfile",
					"    with tempfile.TemporaryDirectory():",
					"        yield",
					"def test_uses_automatic_workspace():",
					"    assert True",
				].join("\n"),
				"tests/domain/e2e/test_unrequested_fixture.py": [
					"import pytest",
					"@pytest.fixture",
					"def unused_workspace():",
					"    import tempfile",
					"    return tempfile.TemporaryDirectory()",
					"def test_does_not_request_workspace():",
					"    assert True",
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
			reporting_root: process.cwd(),
		});
		const execution = configuration.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT);
		const violations = execution.report.violations
			.filter((item) => item.rule_id() === "e2e-without-integration-import")
			.map((item) => [`${item.file()}:${item.line()}`, true]);
		configuration.close_worker_session();

		expect(Object.fromEntries(violations)).toEqual({
			"tests/domain/e2e/test_fixture_scope.py:9": true,
			"tests/domain/e2e/test_fixture_scope.py:11": true,
			"tests/domain/e2e/test_unrequested_fixture.py:6": true,
		});
	});

	test("attributes Python module setup and applicable pytest fixture graphs", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"tests/domain/parent/e2e/conftest.py": [
					"import pytest",
					"@pytest.fixture(autouse=True)",
					"def parent_workspace():",
					"    import tempfile",
					"    return tempfile.TemporaryDirectory()",
				].join("\n"),
				"tests/domain/parent/e2e/nested/test_parent_conftest.py": [
					"def test_uses_parent_conftest_setup():",
					"    assert True",
				].join("\n"),
				"tests/domain/local/e2e/nested/conftest.py": [
					"import pytest",
					"@pytest.fixture(autouse=True)",
					"def local_workspace():",
					"    import tempfile",
					"    return tempfile.TemporaryDirectory()",
				].join("\n"),
				"tests/domain/local/e2e/nested/test_local_conftest.py": [
					"def test_uses_local_conftest_setup():",
					"    assert True",
				].join("\n"),
				"tests/domain/module/e2e/test_set_up_module_scope.py": [
					"import tempfile",
					"import unittest",
					"_workspace = None",
					"def setUpModule():",
					"    global _workspace",
					"    _workspace = tempfile.TemporaryDirectory()",
					"class TestModuleSetup(unittest.TestCase):",
					"    def test_uses_module_workspace(self):",
					"        self.assertTrue(_workspace.name)",
				].join("\n"),
				"tests/domain/chain/e2e/test_fixture_dependency_chain.py": [
					"import pytest",
					"@pytest.fixture",
					"def temporary_workspace():",
					"    import tempfile",
					"    return tempfile.TemporaryDirectory()",
					"@pytest.fixture(autouse=True)",
					"def runtime_setup(temporary_workspace):",
					"    assert temporary_workspace",
					"def test_uses_dependent_autouse_fixture():",
					"    assert True",
				].join("\n"),
				"tests/domain/marked/e2e/test_usefixtures_marker.py": [
					"import pytest",
					"@pytest.fixture",
					"def temporary_workspace():",
					"    import tempfile",
					"    return tempfile.TemporaryDirectory()",
					"@pytest.mark.usefixtures('temporary_workspace')",
					"class TestMarkedFixture:",
					"    def test_uses_class_marked_fixture(self):",
					"        assert True",
				].join("\n"),
				"tests/domain/constant/e2e/test_usefixtures_constant.py": [
					"import pytest",
					"RUNTIME_FIXTURES = ('temporary_workspace',)",
					"@pytest.fixture",
					"def temporary_workspace():",
					"    import tempfile",
					"    return tempfile.TemporaryDirectory()",
					"@pytest.mark.usefixtures(*RUNTIME_FIXTURES)",
					"def test_uses_expanded_fixture_names():",
					"    assert True",
				].join("\n"),
				"tests/domain/module_mark/e2e/test_module_pytestmark.py": [
					"import pytest",
					"pytestmark = pytest.mark.usefixtures('temporary_workspace')",
					"@pytest.fixture",
					"def temporary_workspace():",
					"    import tempfile",
					"    return tempfile.TemporaryDirectory()",
					"def test_uses_module_fixture_mark():",
					"    assert True",
				].join("\n"),
				"tests/domain/alias_mark/e2e/test_aliased_pytest_mark.py": [
					"from pytest import mark as test_mark",
					"import pytest",
					"@pytest.fixture",
					"def temporary_workspace():",
					"    import tempfile",
					"    return tempfile.TemporaryDirectory()",
					"@test_mark.usefixtures('temporary_workspace')",
					"class TestAliasedMark:",
					"    def test_uses_aliased_fixture_mark(self):",
					"        assert True",
				].join("\n"),
				"tests/domain/fixture_alias/e2e/test_fixture_registered_alias.py": [
					"import pytest",
					"@pytest.fixture(name='runtime_workspace')",
					"def temporary_workspace_fixture():",
					"    import tempfile",
					"    return tempfile.TemporaryDirectory()",
					"@pytest.mark.usefixtures('runtime_workspace')",
					"def test_uses_registered_fixture_name():",
					"    assert True",
				].join("\n"),
				"tests/domain/autouse_constant/e2e/test_autouse_constant.py": [
					"import pytest",
					"AUTOUSE_ENABLED = True",
					"@pytest.fixture(autouse=AUTOUSE_ENABLED)",
					"def temporary_workspace():",
					"    import tempfile",
					"    return tempfile.TemporaryDirectory()",
					"def test_uses_constant_autouse_fixture():",
					"    assert True",
				].join("\n"),
				"tests/domain/autouse_alias/e2e/test_autouse_alias.py": [
					"from pytest import fixture as system_fixture",
					"@system_fixture(autouse=True)",
					"def temporary_workspace():",
					"    import tempfile",
					"    return tempfile.TemporaryDirectory()",
					"def test_uses_aliased_autouse_fixture():",
					"    assert True",
				].join("\n"),
				"tests/domain/autouse_options/e2e/test_autouse_options.py": [
					"import pytest",
					"FIXTURE_OPTIONS = {'autouse': True}",
					"@pytest.fixture(**FIXTURE_OPTIONS)",
					"def temporary_workspace():",
					"    import tempfile",
					"    return tempfile.TemporaryDirectory()",
					"def test_uses_expanded_autouse_options():",
					"    assert True",
				].join("\n"),
				"tests/domain/autouse_spread/e2e/test_autouse_spread.py": [
					"import pytest",
					"BASE_FIXTURE_OPTIONS = {'autouse': True}",
					"FIXTURE_OPTIONS = {**BASE_FIXTURE_OPTIONS}",
					"@pytest.fixture(**FIXTURE_OPTIONS)",
					"def temporary_workspace():",
					"    import tempfile",
					"    return tempfile.TemporaryDirectory()",
					"def test_uses_spread_autouse_fixture():",
					"    assert True",
				].join("\n"),
				"tests/domain/pytestmark_alias/e2e/test_pytestmark_alias.py": [
					"import pytest",
					"RUNTIME_FIXTURE_MARK = pytest.mark.usefixtures('temporary_workspace')",
					"pytestmark = [RUNTIME_FIXTURE_MARK]",
					"@pytest.fixture",
					"def temporary_workspace():",
					"    import tempfile",
					"    return tempfile.TemporaryDirectory()",
					"def test_uses_module_fixture_mark_alias():",
					"    assert True",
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
			reporting_root: process.cwd(),
		});
		const execution = configuration.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT);
		const violations = execution.report.violations
			.filter((item) => item.rule_id() === "e2e-without-integration-import")
			.map((item) => [`${item.file()}:${item.line()}`, true]);
		configuration.close_worker_session();

		expect(violations).toEqual([]);
	});

	test("does not attribute nested Python helper bindings to their enclosing test", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"src/domain/json_value_view.py": "class JsonValueView: pass",
				"tests/domain/e2e/test_nested_helpers.py": [
					"import unittest",
					"from src.domain.json_value_view import JsonValueView",
					"class TestNestedHelpers(unittest.TestCase):",
					"    def test_parameter_helper(self):",
					"        def endpoint_label(socket: str) -> str:",
					"            return socket",
					"        self.assertEqual(endpoint_label('localhost'), 'localhost')",
					"        self.assertIsNotNone(JsonValueView)",
					"    def test_assignment_helper(self):",
					"        def endpoint_label():",
					"            socket = 'localhost'",
					"            return socket",
					"        self.assertEqual(endpoint_label(), 'localhost')",
					"        self.assertIsNotNone(JsonValueView)",
					"    def test_plain(self):",
					"        self.assertIsNotNone(JsonValueView)",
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
			reporting_root: process.cwd(),
		});
		const execution = configuration.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT);
		const violations = execution.report.violations
			.filter((item) => item.rule_id() === "e2e-without-integration-import")
			.map((item) => [`${item.file()}:${item.line()}`, true]);
		configuration.close_worker_session();

		expect(Object.fromEntries(violations)).toEqual({
			"tests/domain/e2e/test_nested_helpers.py:4": true,
			"tests/domain/e2e/test_nested_helpers.py:9": true,
			"tests/domain/e2e/test_nested_helpers.py:15": true,
		});
	});
});
