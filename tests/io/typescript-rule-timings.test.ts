import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { LintReportMode } from "src/lint_execution_types";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("TypeScript rule timings", () => {
	test("reports TypeScript AST dispatcher timings", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const request = fixture.fixture_lint_request({
			"tools/coding-lint/index.ts": "export function run(): string { return 'ok'; }",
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
		const names = new Set(options.stage_timer.durations().map((duration) => duration.name));

		expect({
			post_remaining: names.has("file-analysis.typescript.post-remaining"),
			coding_rules: names.has("file-analysis.typescript.post-remaining.coding-rules"),
			ast_rules: names.has("file-analysis.typescript.post-remaining.coding-rules.ast-rules"),
			node_dispatch: names.has("file-analysis.typescript.post-remaining.coding-rules.ast-rules.node-rules"),
		}).toEqual({ post_remaining: true, coding_rules: true, ast_rules: true, node_dispatch: true });
	});

	test("reports TypeScript class metrics substage timings", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const request = fixture.fixture_lint_request({
			"tools/coding-lint/example.ts": [
				"export class Example {",
				"  private readonly value = 1;",
				"  public read(): number { return this.value; }",
				"}",
			].join("\n"),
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
		const names = new Set(options.stage_timer.durations().map((duration) => duration.name));

		expect({
			source_index: names.has("typescript.class-metrics.source-index"),
			class_reporter: names.has("typescript.class-metrics.class-reporter"),
		}).toEqual({ source_index: true, class_reporter: true });
	});

	test.each([
		{
			case_name: "plain code",
			source: "const result = 1;",
			expected: { has_bind: false, has_type_guard: false, has_bare_alias: false },
		},
		{
			case_name: "a type guard",
			source: `function is_text(value: unknown): value is string {
	return typeof value === "string";
}
	const result = is_text("ready");`,
			expected: { has_bind: true, has_type_guard: true, has_bare_alias: false },
		},
		{
			case_name: "a bare alias",
			source: "type ExistingAlias = ExistingType;",
			expected: { has_bind: false, has_type_guard: false, has_bare_alias: true },
		},
	])("times syntax rules only for applicable node kinds: $case_name", ({ source, expected }) => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const request = fixture.fixture_lint_request({ "tools/coding-lint/index.ts": source });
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
		const rule_timings = new Set(options.stage_timer.durations().map((duration) => duration.name));

		expect({
			has_bind: rule_timings.has("rule.typescript-bind"),
			has_type_guard: rule_timings.has("rule.typescript-type-guard"),
			has_bare_alias: rule_timings.has("rule.typescript-bare-type-alias"),
		}).toEqual(expected);
	});
});
