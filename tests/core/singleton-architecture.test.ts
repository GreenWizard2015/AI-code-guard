import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { SINGLETON_ARCHITECTURE_CASE_FILES, SINGLETON_FILES } from "tests/core/constants/architecture/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("project singleton analysis", () => {
	test("reports singleton-like instances and Python class variables", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const lint_configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const violations = fixture.with_lint_request(
			lint_configuration,
			SINGLETON_ARCHITECTURE_CASE_FILES,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const singleton_violations = violations.filter(
			(item) =>
				item.rule_id() === "singleton" &&
				(item.file().endsWith("registry.py") || Object.keys(SINGLETON_FILES).includes(item.file())),
		);
		const singleton_locations = singleton_violations
			.filter((item) => !item.file().endsWith("registry.py"))
			.map((item) => `${item.file().split("/").at(-1)}:${item.line()}`);
		const registry_lines = singleton_violations
			.filter((item) => item.file().endsWith("registry.py"))
			.map((item) => item.line());
		const unique_registry_lines = new Set(registry_lines);
		const registry_summary = {
			count: registry_lines.length,
			first_line: Math.min(...registry_lines),
			last_line: Math.max(...registry_lines),
			unique_lines: unique_registry_lines.size,
		};
		expect({
			count: singleton_locations.length,
			locations: Object.fromEntries(singleton_locations.map((location) => [location, true])),
			registry_summary,
		}).toEqual({
			count: 15,
			locations: {
				"array-destructured-class-alias.ts:3": true,
				"assigned-class-alias.ts:3": true,
				"destructured-class-alias.py:3": true,
				"destructured-class-alias.ts:3": true,
				"imported-class-alias.py:3": true,
				"imported-module-singleton.py:2": true,
				"imported-singleton-lower.py:2": true,
				"imported-singleton.py:2": true,
				"imported-singleton.ts:2": true,
				"namespace-class-alias.ts:3": true,
				"qualified-namespace-singleton.ts:2": true,
				"singleton.py:3": true,
				"singleton.ts:2": true,
				"singleton.ts:6": true,
				"singleton.ts:9": true,
			},
			registry_summary: { count: 5, first_line: 6, last_line: 10, unique_lines: 5 },
		});
	});

	test("distinguishes escaped instances from locally owned composition roots", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const lint_configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const violations = fixture.with_lint_request(
			lint_configuration,
			SINGLETON_ARCHITECTURE_CASE_FILES,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const scenario_files = [
			"assigned-singleton.ts",
			"wrapped-singleton.py",
			"conditional-singleton.ts",
			"captured-block-singleton.ts",
			"captured-block-alias-singleton.ts",
		];
		const by_file = new Map(
			violations
				.filter((item) => item.rule_id() === "singleton" && scenario_files.includes(item.file()))
				.map((item) => [item.file(), item.line()]),
		);
		expect(Object.fromEntries(by_file)).toEqual({
			"assigned-singleton.ts": 3,
			"wrapped-singleton.py": 5,
			"conditional-singleton.ts": 3,
			"captured-block-singleton.ts": 4,
			"captured-block-alias-singleton.ts": 5,
		});
	});
});
