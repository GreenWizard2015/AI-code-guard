import { describe, expect, test } from "@jest/globals";
import { LintProjectContextStore } from "src/core/project-context/lint_project_context_store";
import { NodePathAdapter } from "src/node_path_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { ProjectSourceImportCache } from "src/core/project-source/imports/project_source_import_cache";
import { ProjectSourcePython } from "src/core/project-source/project_source_python";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import type { ProjectContextState } from "src/model_types";
import type { LintRunStatistics } from "src/types";
import { ProjectSourceImportCacheTestFixture } from "tests/core/project-source/imports/project_source_import_cache_test_fixture";
import { PROJECT_ROOT } from "tests/core/constants";

describe("project source import cache", () => {
	test.each([
		{
			name: "rejects a runtime module",
			file: "src/index.ts",
			path: "src/index.ts",
			specifier: "src/worker.mjs",
			expected: false,
		},
		{
			name: "accepts a TypeScript module",
			file: "src/index.ts",
			path: "src/index.ts",
			specifier: "src/missing.ts",
			expected: true,
		},
	])("$name", ({ file, path, specifier, expected }) => {
		const path_adapter = new NodePathAdapter();
		const source_io = new InMemoryProjectSourceIO(new Map<string, string>(), path_adapter);
		const statistics: LintRunStatistics = {
			source_reads: 0,
			typescript_parses: 0,
			python_parses: 0,
			source_records: 0,
		};
		const context_state: ProjectContextState = {
			available: false,
			value: new LintProjectContextStore([], statistics, source_io),
		};
		const python = new ProjectSourcePython(PROJECT_ROOT, new PythonImportFileIndex(path_adapter));
		const fixture = new ProjectSourceImportCacheTestFixture(context_state, python);
		const cache = new ProjectSourceImportCache(
			fixture.context_state(),
			fixture,
			fixture,
		);
		const actual = cache.should_check({
			file,
			path,
			specifier,
			files: new Set<string>(),
			python: fixture.python(),
		});

		expect(actual).toBe(expected);
	});

	test.each([
		{
			name: "accepts an extensionless import",
			file: "src/index.ts",
			path: "src/index.ts",
			specifier: "./missing-module",
			expected: true,
		},
		{
			name: "rejects a foreign Python import",
			file: "src/index.py",
			path: "src/index.py",
			specifier: "./module.ts",
			expected: false,
		},
	])("$name", ({ file, path, specifier, expected }) => {
		const path_adapter = new NodePathAdapter();
		const source_io = new InMemoryProjectSourceIO(new Map<string, string>(), path_adapter);
		const statistics: LintRunStatistics = {
			source_reads: 0,
			typescript_parses: 0,
			python_parses: 0,
			source_records: 0,
		};
		const context_state: ProjectContextState = {
			available: false,
			value: new LintProjectContextStore([], statistics, source_io),
		};
		const python = new ProjectSourcePython(PROJECT_ROOT, new PythonImportFileIndex(path_adapter));
		const fixture = new ProjectSourceImportCacheTestFixture(context_state, python);
		const cache = new ProjectSourceImportCache(
			fixture.context_state(),
			fixture,
			fixture,
		);
		const actual = cache.should_check({
			file,
			path,
			specifier,
			files: new Set<string>(),
			python: fixture.python(),
		});

		expect(actual).toBe(expected);
	});
});
