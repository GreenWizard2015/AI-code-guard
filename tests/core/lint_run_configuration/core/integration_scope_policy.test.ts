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

describe("TypeScript integration test path policy", () => {
	test("attributes TypeScript integration imports to each test and its hooks", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"src/domain/service.ts": "export class Service { public status(): string { return 'ready'; } }",
				"tests/domain/e2e/service.test.ts": [
					'import { Service } from "src/domain/service";',
					"beforeTests(() => { require('node:child_process'); });",
					'test("reports status", () => { expect(new Service().status()).toBe("ready"); });',
				].join("\n"),
				"tests/domain/e2e/plain.test.ts": [
					'import { Service } from "src/domain/service";',
					'test("reports status", () => { expect(new Service().status()).toBe("ready"); });',
				].join("\n"),
				"tests/domain/service.test.ts": [
					'import { Service } from "src/domain/service";',
					"beforeEach(async () => { await import('node:http'); });",
					'test("reports status", () => { expect(new Service().status()).toBe("ready"); });',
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
		const execution = configuration.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT);
		const scope_paths = execution.report.violations
			.filter((item) => item.rule_id() === "e2e-scope")
			.map((item) => item.file())
			.sort();
		const missing_import_paths = execution.report.violations
			.filter((item) => item.rule_id() === "e2e-without-integration-import")
			.map((item) => item.file())
			.sort();
		configuration.close_worker_session();

		expect({ scope_paths, missing_import_paths }).toEqual({
			scope_paths: ["tests/domain/service.test.ts"],
			missing_import_paths: ["tests/domain/e2e/plain.test.ts"],
		});
	});

	test("flags only the unit test in a mixed e2e file", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"src/domain/service.ts": "export class Service { public status(): string { return 'ready'; } }",
				"tests/domain/e2e/service.test.ts": [
					'import { Service } from "src/domain/service";',
					'import { readFileSync } from "node:fs";',
					'describe("Service", () => {',
					'  test("reads a file", () => { expect(readFileSync("state.txt", "utf8")).toBe(""); });',
					'  test("reports status", () => { expect(new Service().status()).toBe("ready"); });',
					"});",
					"",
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
		const execution = configuration.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT);
		const violations = execution.report.violations
			.filter((item) => item.rule_id() === "e2e-without-integration-import")
			.map((item) => ({ file: item.file(), line: item.line() }));
		configuration.close_worker_session();

		expect(violations).toEqual([{ file: "tests/domain/e2e/service.test.ts", line: 5 }]);
	});

	test("recognizes CommonJS Jest aliases and ignores type-only system imports", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"tests/domain/e2e/aliased.test.ts": [
					"const { test: case_test, describe: group, beforeEach: before_each } = require('@jest/globals');",
					"import type { Stats } from 'node:fs';",
					"group('aliased cases', () => {",
					"  group('hook aliases', () => {",
					"    before_each(() => { require('node:child_process'); });",
					"    case_test('inherits a system setup hook', () => { expect(true).toBe(true); });",
					"  });",
					"  case_test('uses only a system type', () => { const value: Stats | undefined = undefined; expect(value).toBeUndefined(); });",
					"});",
					"",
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
		const execution = configuration.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT);
		const violations = execution.report.violations
			.filter((item) => item.rule_id() === "e2e-without-integration-import")
			.map((item) => ({ file: item.file(), line: item.line() }));
		configuration.close_worker_session();

		expect(violations).toEqual([{ file: "tests/domain/e2e/aliased.test.ts", line: 8 }]);
	});

	test("does not count a local variable that shadows a system import", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"tests/domain/e2e/shadowed.test.ts": [
					"import { readFileSync } from 'node:fs';",
					"import { describe, expect, test } from '@jest/globals';",
					"describe('local shadowing', () => {",
					"  test('uses a local function', () => {",
					"    const readFileSync = (value: string): string => value;",
					"    expect(readFileSync('ready')).toBe('ready');",
					"  });",
					"});",
					"",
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
		const execution = configuration.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT);
		const violations = execution.report.violations
			.filter((item) => item.rule_id() === "e2e-without-integration-import")
			.map((item) => ({ file: item.file(), line: item.line() }));
		configuration.close_worker_session();

		expect(violations).toEqual([{ file: "tests/domain/e2e/shadowed.test.ts", line: 4 }]);
	});

	test("does not count a catch binding that shadows a system import", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"tests/domain/e2e/catch_shadow.test.ts": [
					"import { readFileSync } from 'node:fs';",
					"test('catches malformed JSON', () => {",
					"  try { JSON.parse('{'); } catch (readFileSync) { expect(readFileSync).toBeInstanceOf(SyntaxError); }",
					"});",
					"",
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
		const execution = configuration.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT);
		const violations = execution.report.violations
			.filter((item) => item.rule_id() === "e2e-without-integration-import")
			.map((item) => ({ file: item.file(), line: item.line() }));
		configuration.close_worker_session();

		expect(violations).toEqual([{ file: "tests/domain/e2e/catch_shadow.test.ts", line: 2 }]);
	});
});
