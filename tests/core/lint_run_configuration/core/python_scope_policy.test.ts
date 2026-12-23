import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { LintReportMode } from "src/lint_execution_types";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { InMemoryLintProject } from "tests/core/lint-run-configuration-project";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";

describe("Python E2E scope policy", () => {
	test("requires e2e placement for Python helper modules with system imports", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"tests/domain/support.py": "import tempfile\n",
				"tests/domain/e2e/support.py": "import tempfile\n",
				"tests/domain/e2e/temp_directory_helper.py": [
					"import tempfile",
					"from pathlib import Path",
					"",
					"class TemporaryDirectoryFixture:",
					"    def create(self) -> str:",
					"        with tempfile.TemporaryDirectory() as directory:",
					"            return str(Path(directory))",
				].join("\n"),
				"tests/domain/test_imported_helper.py": [
					"import unittest",
					"from tests.domain.e2e.temp_directory_helper import TemporaryDirectoryFixture",
					"",
					"class TestImportedHelper(unittest.TestCase):",
					"    def test_uses_temporary_directory_helper(self) -> None:",
					"        result = TemporaryDirectoryFixture().create()",
					"        self.assertTrue(result)",
				].join("\n"),
				"tests/domain/e2e/test_imported_helper.py": [
					"import unittest",
					"from tests.domain.e2e.temp_directory_helper import TemporaryDirectoryFixture",
					"",
					"class TestImportedHelper(unittest.TestCase):",
					"    def test_uses_temporary_directory_helper(self) -> None:",
					"        result = TemporaryDirectoryFixture().create()",
					"        self.assertTrue(result)",
				].join("\n"),
				"tests/domain/e2e/test_unused_imported_helper.py": [
					"import unittest",
					"from tests.domain.e2e.temp_directory_helper import TemporaryDirectoryFixture",
					"",
					"class TestUnusedImportedHelper(unittest.TestCase):",
					"    def test_does_not_use_temporary_directory_helper(self) -> None:",
					"        self.assertTrue(True)",
				].join("\n"),
			},
			new InMemoryFileIO(),
			project_context_adapters_1,
		);
		project.initialize_sources();
		const configuration = new LintRunConfiguration({
			source_io: project._source_io,
			file_io: project._file_io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: process.cwd(),
		});
		const execution = configuration.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT);
		const paths = execution.report.violations
			.filter((item) => item.rule_id() === "e2e-scope" || item.rule_id() === "e2e-without-integration-import")
			.map((item) => ({ rule: item.rule_id(), file: item.file(), line: item.line() }))
			.sort((left, right) => left.file.localeCompare(right.file));
		configuration.close_worker_session();

		expect({
			path_count: 3,
			first: paths[0],
			second: paths[1],
			third: paths[2],
		}).toEqual({
			path_count: 3,
			first: {
				rule: "e2e-without-integration-import",
				file: "tests/domain/e2e/test_unused_imported_helper.py",
				line: 5,
			},
			second: { rule: "e2e-scope", file: "tests/domain/support.py", line: 1 },
			third: { rule: "e2e-scope", file: "tests/domain/test_imported_helper.py", line: 1 },
		});
	});

	test("attributes a plain E2E helper import only to the test that uses it", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"tests/domain/e2e/support.py": ["def make_value():", "    return 'ready'"].join("\n"),
				"tests/domain/e2e/test_helper_usage.py": [
					"import unittest",
					"from tests.domain.e2e.support import make_value",
					"class TestHelperUsage(unittest.TestCase):",
					"    def test_uses_helper(self):",
					"        self.assertEqual(make_value(), 'ready')",
					"    def test_does_not_use_helper(self):",
					"        self.assertTrue(True)",
				].join("\n"),
			},
			new InMemoryFileIO(),
			project_context_adapters_1,
		);
		project.initialize_sources();
		const configuration = new LintRunConfiguration({
			source_io: project._source_io,
			file_io: project._file_io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: process.cwd(),
		});
		const violations = configuration
			.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT)
			.report.violations.filter((item) => item.rule_id() === "e2e-without-integration-import")
			.map((item) => ({ file: item.file(), line: item.line() }));
		configuration.close_worker_session();

		expect(violations).toEqual([{ file: "tests/domain/e2e/test_helper_usage.py", line: 6 }]);
	});

	test("collects Python integration imports inside setUp", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"src/domain/service.py": ["class Service:", "    def status(self):", "        return 'ready'"].join("\n"),
				"tests/domain/e2e/test_service.py": [
					"import unittest",
					"from src.domain.service import Service",
					"class TestService(unittest.TestCase):",
					"    def setUp(self):",
					"        import subprocess",
					"        import tempfile",
					"        self.service = Service()",
					"    def test_status(self):",
					"        self.assertEqual(self.service.status(), 'ready')",
				].join("\n"),
			},
			new InMemoryFileIO(),
			project_context_adapters_1,
		);
		project.initialize_sources();
		const configuration = new LintRunConfiguration({
			source_io: project._source_io,
			file_io: project._file_io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: process.cwd(),
		});
		const execution = configuration.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT);
		const paths = execution.report.violations
			.filter((item) => item.rule_id() === "e2e-scope")
			.map((item) => item.file());
		configuration.close_worker_session();

		expect(paths).toEqual([]);
	});

	test("flags an e2e test whose class has no marked setup or test import", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"src/domain/service.py": ["class Service:", "    def status(self):", "        return 'ready'"].join("\n"),
				"tests/domain/e2e/test_service.py": [
					"import unittest",
					"from src.domain.service import Service",
					"class TestIntegrationService(unittest.TestCase):",
					"    def setUp(self):",
					"        import subprocess",
					"        subprocess.run(['true'], check=True)",
					"    def test_status(self):",
					"        self.assertEqual(Service().status(), 'ready')",
					"class TestUnitService(unittest.TestCase):",
					"    def test_status(self):",
					"        self.assertEqual(Service().status(), 'ready')",
				].join("\n"),
			},
			new InMemoryFileIO(),
			project_context_adapters_1,
		);
		project.initialize_sources();
		const configuration = new LintRunConfiguration({
			source_io: project._source_io,
			file_io: project._file_io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: process.cwd(),
		});
		const execution = configuration.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT);
		const violations = execution.report.violations
			.filter((item) => item.rule_id() === "e2e-without-integration-import")
			.map((item) => ({ file: item.file(), line: item.line() }));
		configuration.close_worker_session();

		expect(violations).toEqual([{ file: "tests/domain/e2e/test_service.py", line: 10 }]);
	});
});
