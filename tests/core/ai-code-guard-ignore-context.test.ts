import { resolve } from "node:path";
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
import { NodePlatformAdapter } from "src/node_platform_adapter";
import type { ViolationContract } from "src/reporting_protocols";
import { AiCodeGuardIgnoreRule } from "src/rules/support/directory_structure/ai_code_guard_ignore_rule";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PROJECT_ROOT } from "tests/core/constants";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";

describe("AI Code Guard ignore configuration in project context", () => {
	test("reports the state directory when no gitignore excludes it", () => {
		const root = "/virtual/unignored-state-project";
		const source_io = new InMemoryProjectSourceIO(new Map(), new NodePathAdapter());
		const violations: ViolationContract[] = [];
		const rule = new AiCodeGuardIgnoreRule(source_io, new NodePathAdapter(), new NodePlatformAdapter());

		rule.append(violations, root);

		expect(violations.map((violation) => violation.rule_id())).toEqual(["ai-code-guard-directory-ignored"]);
	});

	test("retains a root gitignore omitted from the provided source text map", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const root = "/virtual/ignore-context-project";
		const source_file = resolve(root, "src/entry.ts");
		const gitignore_file = resolve(root, ".gitignore");
		const source_io = new InMemoryProjectSourceIO(
			new Map([
				[source_file, "export const ready = true;"],
				[gitignore_file, ".ai-code-guard\n"],
			]),
			new NodePathAdapter(),
		);
		const configuration = new LintRunConfiguration({
			source_io: source_io,
			file_io: new InMemoryFileIO(),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(adapter_fixture_1.adapters().typescript_ast_adapters.typescript),
			project_context_adapters: adapter_fixture_1.adapters(),
			reporting_root: PROJECT_ROOT,
		});
		const execution = configuration.lint_report(
			{
				repo_root: root,
				ignored_directories: [],
				stage_timer: new LintStageTimer(),
				inputs: {
					files: [source_file],
					project_files: [source_file],
					ignored_files: [],
					markdown_files: [],
					ignore_files: [gitignore_file],
				},
				source_texts: new Map([[source_file, "export const ready = true;"]]),
				configuration_snapshot_complete: true,
				entry_files: [],
				project_analysis_enabled: false,
				cache_miss_usage: 101,
				source_filters: {
					check_source_filters: false,
					apply_source_filters: true,
				},
			},
			LintReportMode.IN_MEMORY_PROJECT,
		);
		const context_source_io = execution.context.source_io();
		const source_available = context_source_io.source_available(gitignore_file);
		const source_text = context_source_io.source_text(gitignore_file);
		const violations: ViolationContract[] = [];
		const rule = new AiCodeGuardIgnoreRule(context_source_io, new NodePathAdapter(), new NodePlatformAdapter());
		rule.append(violations, root);

		expect({
			source_available,
			source_text,
			ignored_directory_violation: violations.some(
				(violation) => violation.rule_id() === "ai-code-guard-directory-ignored",
			),
		}).toEqual({
			source_available: true,
			source_text: ".ai-code-guard\n",
			ignored_directory_violation: false,
		});
	});
});
