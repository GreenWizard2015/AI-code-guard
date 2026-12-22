import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";

import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { CliApplication } from "src/core/cli_application";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodePathAdapter } from "src/node_path_adapter";
import { PROJECT_ROOT } from "tests/core/constants";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TaskReviewCacheScenario } from "tests/core/support/cli/task_review_cache_scenario";
import { TaskReviewMemoryFixture } from "tests/core/support/cli/task_review_memory_fixture";

describe("coding-lint cache and review reporting", () => {
	test("preserves blocking diagnostics on a warm complete-cache CLI run", async () => {
		const fixture_factory = new TaskReviewMemoryFixture();
		const fixture = fixture_factory.create("type Value = string;\n");
		const cli = fixture.cli();
		const direct_status = await CliApplication.prototype.run_project.call(
			cli,
			fixture.cli_options(true, false, "none"),
			fixture.stage_timer(),
		);
		const scenario = new TaskReviewCacheScenario();
		const result = await scenario.warm_cli_cache(cli, fixture);
		expect(direct_status.lint_failed).toBe(true);
		expect(result).toEqual({
			cold_exit_is_failure: true,
			warm_exit_is_failure: true,
			same_report: true,
			cache_exists: true,
		});
	});

	test("returns a failing status for a pending review without an agent", async () => {
		const fixture_factory = new TaskReviewMemoryFixture();
		const fixture = fixture_factory.create("const value = 1;\n");
		fixture._io.create_directory(join(fixture._root, ".ai-code-guard", "review"));
		fixture._io
			.file(join(fixture._root, ".ai-code-guard", "review", "pending.md"))
			.write_text("confirmed pending review\n");
		const cli = fixture.cli();
		const status = await CliApplication.prototype.run_project.call(
			cli,
			fixture.cli_options(false, false, "none"),
			fixture.stage_timer(),
		);
		expect(status).toEqual({ lint_failed: true, review_failed: true, termination: { kind: "normal", code: 0 } });
	});

	test("preserves a global unused-class diagnostic on a warm analysis-cache consumer", () => {
		const adapter_assembly = new ProjectContextAdapterAssembly();
		const project_context_adapters = adapter_assembly.adapters();
		const fixture_factory = new TaskReviewMemoryFixture();
		const fixture = fixture_factory.create("export class UnusedClass {}\n");
		const configuration = new LintRunConfiguration({
			source_io: fixture._source_io,
			file_io: fixture._io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(
				(() => {
					const adapter_factory = new TypeScriptAstAdapters();
					const dependencies = adapter_factory.dependencies();
					return dependencies.typescript;
				})(),
			),
			project_context_adapters,
			reporting_root: PROJECT_ROOT,
		});
		const inputs = configuration.input_files(fixture._root, []);
		const scenario = new TaskReviewCacheScenario();
		const results = scenario.warm_unused_class_diagnostics(configuration, fixture);
		expect(inputs.files).toHaveLength(1);
		expect({
			first_count: results.first.length,
			same_count: results.first.length === results.second.length,
			same_diagnostics: results.first.every((diagnostic, index) => diagnostic === results.second[index]),
			second_count: results.second.length,
		}).toEqual({ first_count: 1, same_count: true, same_diagnostics: true, second_count: 1 });
	});

	test("invalidates global diagnostics after a source edit", () => {
		const adapter_assembly = new ProjectContextAdapterAssembly();
		const project_context_adapters = adapter_assembly.adapters();
		const fixture_factory = new TaskReviewMemoryFixture();
		const fixture = fixture_factory.create("export class UnusedClass {}\n");
		const configuration = new LintRunConfiguration({
			source_io: fixture._source_io,
			file_io: fixture._io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(
				(() => {
					const adapter_factory = new TypeScriptAstAdapters();
					const dependencies = adapter_factory.dependencies();
					return dependencies.typescript;
				})(),
			),
			project_context_adapters,
			reporting_root: PROJECT_ROOT,
		});
		const inputs = configuration.input_files(fixture._root, []);
		const scenario = new TaskReviewCacheScenario();
		const counts = scenario.invalidated_unused_class_diagnostics(configuration, fixture);
		expect(inputs.files).toHaveLength(1);
		expect(counts).toEqual({ initial: 1, changed: 0 });
	});

});
