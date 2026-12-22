import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { LintReportMode } from "src/lint_execution_types";
import { LintStageTimer } from "src/lint_stage_timer";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("TypeScript source file cache", () => {
	test("parses each TypeScript file in the initial snapshot", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const request = fixture.fixture_lint_request({
			"tools/coding-lint/first.ts": "export const first = 1;\n",
			"tools/coding-lint/second.ts": "export const second = 1;\n",
		});
		const file_io = new InMemoryFileIO();
		file_io.seed_files(request.options.source_texts);
		const configuration = new LintRunConfiguration({
			source_io: new InMemoryProjectSourceIO(request.options.source_texts, new NodePathAdapter()),
			file_io: file_io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters,
			reporting_root: PROJECT_ROOT,
		});
		const initial = configuration.lint_report(
			{ ...request.options, stage_timer: new LintStageTimer() },
			LintReportMode.PROJECT,
		);

		expect(initial.context.statistics().typescript_parses).toBe(2);
	});

	test("reparses only the TypeScript file changed between snapshots", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const request = fixture.fixture_lint_request({
			"tools/coding-lint/first.ts": "export const first = 1;\n",
			"tools/coding-lint/second.ts": "export const second = 1;\n",
		});
		const file_io = new InMemoryFileIO();
		file_io.seed_files(request.options.source_texts);
		const configuration = new LintRunConfiguration({
			source_io: new InMemoryProjectSourceIO(request.options.source_texts, new NodePathAdapter()),
			file_io: file_io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters,
			reporting_root: PROJECT_ROOT,
		});
		const options = { ...request.options, stage_timer: new LintStageTimer() };
		configuration.lint_report(options, LintReportMode.PROJECT);
		const changed_texts = new Map(request.options.source_texts);
		const first_file = changed_texts.keys().next().value ?? "";
		changed_texts.set(first_file, "export const first = 2;\n");
		const changed = configuration.lint_report(
			{ ...options, source_texts: changed_texts, stage_timer: new LintStageTimer() },
			LintReportMode.PROJECT,
		);

		expect(changed.context.statistics().typescript_parses).toBe(1);
	});

	test("does not parse TypeScript again for an identical project snapshot", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const request = fixture.fixture_lint_request({
			"tools/coding-lint/only.ts": "export const value = 1;\n",
		});
		const file_io = new InMemoryFileIO();
		file_io.seed_files(request.options.source_texts);
		const configuration = new LintRunConfiguration({
			source_io: new InMemoryProjectSourceIO(request.options.source_texts, new NodePathAdapter()),
			file_io: file_io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters,
			reporting_root: PROJECT_ROOT,
		});
		const options = { ...request.options, stage_timer: new LintStageTimer() };
		const initial = configuration.lint_report(options, LintReportMode.PROJECT);
		const repeated = configuration.lint_report(options, LintReportMode.PROJECT);

		expect([initial.context.statistics().typescript_parses, repeated.context.statistics().typescript_parses]).toEqual([
			1, 0,
		]);
	});
});
