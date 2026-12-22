import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { LintProjectContextStore } from "src/core/project-context/lint_project_context_store";
import { LintRunProjectSourceScope } from "src/core/project-context/lint_run_project_source_scope";
import { ProjectSourceScanner } from "src/core/project-source/project_source_scanner";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { NodePathAdapter } from "src/node_path_adapter";
import type { LintRunInventory } from "src/project_analysis_types";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PROJECT_ROOT } from "tests/core/constants";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";

describe("LintRunProjectSourceScope", () => {
	test("restores snapshot capture state after a successful operation", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const path_adapter = new NodePathAdapter();
		const source_io = new InMemoryProjectSourceIO(new Map(), path_adapter);
		const context = new LintProjectContextStore(
			[],
			{ source_reads: 0, typescript_parses: 0, python_parses: 0, source_records: 0 },
			source_io,
		);
		const inventory: LintRunInventory = {
			files: [],
			entry_files: [],
			ignored_files: new Set(),
			ignored_directories: new Set(),
			project_files: [],
			markdown_files: [],
		};
		const scanner = new ProjectSourceScanner(
			"/virtual/project",
			{
				reporting_root: PROJECT_ROOT,
				context_state: { available: true, value: context },
				entry_files: inventory.entry_files,
				path_adapter,
				typescript_ast_adapters: project_context_adapters.typescript_ast_adapters,
			},
			new SourceFileMapCache(),
			new PythonImportFileIndex(path_adapter),
			new WorkerUrlPaths(
				(() => {
					const adapter_factory = new TypeScriptAstAdapters();
					const dependencies = adapter_factory.dependencies();
					return dependencies.typescript;
				})(),
			),
		);
		const scope = new LintRunProjectSourceScope({
			root: "/virtual/project",
			project_files: inventory.project_files,
			context,
			ignored_files: inventory.ignored_files,
			scanner,
			file_io: new InMemoryFileIO(),
			directory_files: { virtual_project: false, files: inventory.files },
			project_rule_snapshots: [],
			path_adapter,
		});
		const project_scope = scope.project_analysis();

		const capture_states = {
			before: project_scope.snapshot_capture_active(),
			during: project_scope.capture_snapshots_during(() => project_scope.snapshot_capture_active()),
			after: project_scope.snapshot_capture_active(),
		};
		expect(capture_states).toEqual({ before: false, during: true, after: false });
	});

	test("restores snapshot capture state when an operation fails", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const path_adapter = new NodePathAdapter();
		const source_io = new InMemoryProjectSourceIO(new Map(), path_adapter);
		const context = new LintProjectContextStore(
			[],
			{ source_reads: 0, typescript_parses: 0, python_parses: 0, source_records: 0 },
			source_io,
		);
		const inventory: LintRunInventory = {
			files: [],
			entry_files: [],
			ignored_files: new Set(),
			ignored_directories: new Set(),
			project_files: [],
			markdown_files: [],
		};
		const scanner = new ProjectSourceScanner(
			"/virtual/project",
			{
				reporting_root: PROJECT_ROOT,
				context_state: { available: true, value: context },
				entry_files: inventory.entry_files,
				path_adapter,
				typescript_ast_adapters: project_context_adapters.typescript_ast_adapters,
			},
			new SourceFileMapCache(),
			new PythonImportFileIndex(path_adapter),
			new WorkerUrlPaths(
				(() => {
					const adapter_factory = new TypeScriptAstAdapters();
					const dependencies = adapter_factory.dependencies();
					return dependencies.typescript;
				})(),
			),
		);
		const scope = new LintRunProjectSourceScope({
			root: "/virtual/project",
			project_files: inventory.project_files,
			context,
			ignored_files: inventory.ignored_files,
			scanner,
			file_io: new InMemoryFileIO(),
			directory_files: { virtual_project: false, files: inventory.files },
			project_rule_snapshots: [],
			path_adapter,
		});
		const project_scope = scope.project_analysis();

		expect(() =>
			project_scope.capture_snapshots_during(() => context.source_record("/virtual/project/missing.ts")),
		).toThrow("Lint source is not loaded: /virtual/project/missing.ts");
		expect(project_scope.snapshot_capture_active()).toBe(false);
	});
});
