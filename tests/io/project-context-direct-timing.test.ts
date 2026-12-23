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

describe("direct and startup project context timings", () => {
	test("records direct measurement timestamps", () => {
		const timer = new LintStageTimer();
		const start_time = timer.start_measurement();
		timer.finish_measurement("typescript.ast-rule.direct-timing", start_time);
		const durations = timer.durations();

		expect(durations.map((duration) => duration.name)).toEqual(["typescript.ast-rule.direct-timing"]);
		expect(durations.map((duration) => duration.duration_ms >= 0)).toEqual([true]);
	});

	test("reports aggregate source timing without per-file stages", () => {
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
		configuration.lint_report(options, LintReportMode.PROJECT);
		const timing = options.stage_timer.durations();

		expect({
			has_aggregate_timing: timing.some((item) => item.name === "startup.project-context.read-files"),
			has_per_file_timing: timing.some((item) => item.name.includes("startup.project-context.read-files.file.")),
		}).toEqual({ has_aggregate_timing: true, has_per_file_timing: false });
	});

	test("reports Python bridge stage timing", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const request = fixture.fixture_lint_request({ "tools/coding-lint/helper.py": "value = 1\n" });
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
		const timing = options.stage_timer.durations();

		expect({
			has_batch_timing: timing.some((item) => item.name.endsWith("batch-source-map")),
			has_round_trip_timing: timing.some((item) => item.name.endsWith("bridge-round-trip")),
			has_python_parse_timing: timing.some((item) => item.name.endsWith("python-ast-parse")),
			has_python_build_timing: timing.some((item) => item.name.endsWith("python-ast-build")),
			has_validation_timing: timing.some((item) => item.name.endsWith("response-validation")),
		}).toEqual({
			has_batch_timing: true,
			has_round_trip_timing: true,
			has_python_parse_timing: true,
			has_python_build_timing: true,
			has_validation_timing: true,
		});
	});
});
