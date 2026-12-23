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

describe("E2E scope rule regressions", () => {
	test("places TypeScript test files by runtime import presence", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"tests/domain/unused_marker.test.ts": [
					"import { readFileSync } from 'node:fs';",
					"test('uses a plain value', () => { expect('ready').toBe('ready'); });",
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
		const violations = configuration
			.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT)
			.report.violations.filter((item) => item.rule_id() === "e2e-scope")
			.map((item) => item.file());
		configuration.close_worker_session();

		expect(violations).toEqual(["tests/domain/unused_marker.test.ts"]);
	});

	test("does not attribute a module helper through a shadowing test helper", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"src/domain/service.ts": "export class Service { public static status(): string { return 'ready'; } }",
				"tests/domain/e2e/shadowed_helper.test.ts": [
					"import { Service } from 'src/domain/service';",
					"import { readFileSync } from 'node:fs';",
					"function readConfig(): string { return readFileSync('config.json', 'utf8'); }",
					"test('uses a same-name local helper', () => {",
					"  const readConfig = (): string => Service.status();",
					"  expect(readConfig()).toBe('ready');",
					"});",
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
		const violations = configuration
			.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT)
			.report.violations.filter((item) => item.rule_id() === "e2e-without-integration-import")
			.map((item) => ({ file: item.file(), line: item.line() }));
		configuration.close_worker_session();

		expect(violations).toEqual([{ file: "tests/domain/e2e/shadowed_helper.test.ts", line: 4 }]);
	});

	test("places Python files by imports and respects exception aliases", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"tests/domain/test_unused_marker.py": [
					"import tempfile",
					"def test_plain_value():",
					"    assert 'ready'.upper() == 'READY'",
				].join("\n"),
				"tests/domain/e2e/test_exception_shadow.py": [
					"import json",
					"import socket",
					"def test_parse_error_does_not_use_socket_module():",
					"    try:",
					"        json.loads('{')",
					"    except json.JSONDecodeError as socket:",
					"        assert socket.msg",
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
		const scope_paths = execution.report.violations
			.filter((item) => item.rule_id() === "e2e-scope")
			.map((item) => item.file());
		const missing_import_paths = execution.report.violations
			.filter((item) => item.rule_id() === "e2e-without-integration-import")
			.map((item) => ({ file: item.file(), line: item.line() }));
		configuration.close_worker_session();

		expect({ scope_paths, missing_import_paths }).toEqual({
			scope_paths: ["tests/domain/test_unused_marker.py"],
			missing_import_paths: [{ file: "tests/domain/e2e/test_exception_shadow.py", line: 3 }],
		});
	});
});
