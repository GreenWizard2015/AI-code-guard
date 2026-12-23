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
import { PROJECT_ROOT } from "tests/core/constants";
import { InMemoryLintProject } from "tests/core/lint-run-configuration-project";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";

describe("E2E callback alias attribution", () => {
	test("discovers Jest aliases declared inside suite callbacks", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"src/domain/service.ts": "export class Service { public status(): string { return 'ready'; } }",
				"tests/domain/e2e/local_alias.test.ts": [
					'import { readFileSync } from "node:fs";',
					'import { describe, expect, test } from "@jest/globals";',
					'import { Service } from "src/domain/service";',
					"describe('suite-local aliases', () => {",
					"  const run_case = test;",
					"  run_case('does not use the imported filesystem', () => {",
					"    expect(new Service().status()).toBe('ready');",
					"  });",
					"});",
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
			reporting_root: PROJECT_ROOT,
		});
		const violations = configuration
			.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT)
			.report.violations.filter((item) => item.rule_id() === "e2e-without-integration-import")
			.map((item) => ({ file: item.file(), line: item.line() }));
		configuration.close_worker_session();

		expect(violations).toEqual([{ file: "tests/domain/e2e/local_alias.test.ts", line: 6 }]);
	});

	test("attributes a named beforeEach callback to its tests", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"tests/domain/e2e/named_hook.test.ts": [
					'import { readFileSync } from "node:fs";',
					'import { beforeEach, expect, test } from "@jest/globals";',
					"let setup_content = '';",
					"function load_setup_content(): void {",
					"  setup_content = readFileSync('package.json', 'utf8');",
					"}",
					"beforeEach(load_setup_content);",
					"test('uses the named setup hook', () => { expect(setup_content).toContain('name'); });",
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
			reporting_root: PROJECT_ROOT,
		});
		const violations = configuration
			.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT)
			.report.violations.filter((item) => item.rule_id() === "e2e-without-integration-import");
		configuration.close_worker_session();

		expect(violations).toHaveLength(0);
	});
});
