import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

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
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("project context timing snapshots", () => {
	test("keeps run-local source records and Python parse statistics", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const request = fixture.fixture_lint_request({
			"tools/coding-lint/index.ts": "export const value = 1;\n",
			"tools/coding-lint/helper.py": "value = 1\n",
		});
		const source_io = new InMemoryProjectSourceIO(request.options.source_texts, new NodePathAdapter());
		const file_io = new InMemoryFileIO();
		file_io.seed_files(request.options.source_texts);
		const options = { ...request.options, source_texts: new Map<string, string>() };
		const configuration = new LintRunConfiguration({
			source_io: source_io,
			file_io: file_io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const statistics = configuration.lint_report(options, LintReportMode.PROJECT).context.statistics();

		expect(statistics).toEqual({ source_reads: 2, typescript_parses: 1, python_parses: 1, source_records: 2 });
	});

	test("formats aggregate source timing", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const request = fixture.fixture_lint_request({ "tools/coding-lint/index.ts": "export const value = 1;\n" });
		const source_io = new InMemoryProjectSourceIO(request.options.source_texts, new NodePathAdapter());
		const file_io = new InMemoryFileIO();
		file_io.seed_files(request.options.source_texts);
		const options = { ...request.options, source_texts: new Map<string, string>() };
		const configuration = new LintRunConfiguration({
			source_io: source_io,
			file_io: file_io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		configuration.lint_report(options, LintReportMode.PROJECT);
		options.stage_timer.add_duration({ name: "startup", duration_ms: 1 });
		const formatted_timing = options.stage_timer.format();

		expect({
			shows_aggregate_timing: formatted_timing.includes("read-files:"),
			shows_per_file_timing: formatted_timing.includes("read-files.file."),
		}).toEqual({ shows_aggregate_timing: true, shows_per_file_timing: false });
	});

	test("aggregates named duration records", () => {
		const timer = new LintStageTimer();
		timer.add_duration({ name: "python.bridge", duration_ms: 2 });
		timer.add_duration({ name: "python.bridge", duration_ms: 3 });

		expect(timer.durations()).toEqual([{ name: "python.bridge", duration_ms: 5 }]);
	});
});
