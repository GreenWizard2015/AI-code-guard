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
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("nested generic boundaries", () => {
	test("reports nested generic applications in declarations and signatures", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const violations = fixture.with_lint_request(
			configuration,
			{
				"nested.ts": ["type Stored = Promise<Array<Result>>;", "type Indexed = Map<string, Promise<Result>>;"].join(
					"\n",
				),
				"nested.py": [
					"from typing import Callable",
					"def load(value: dict[str, list[Result]]) -> None:",
					"    return None",
				].join("\n"),
				"boundaries.ts": [
					"class Registry {",
					"    private cache: Map<string, Set<string>>;",
					"    public values: Promise<Array<Result>>;",
					"    public load(value: Map<string, Promise<Result>>): Promise<Array<Result>> { throw new Error(); }",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const nested_type_locations = violations
			.filter((item) => item.rule_id() === "nested-generic-type")
			.map((item) => `${item.file()}:${item.line()}`)
			.sort();
		expect({
			count: nested_type_locations.length,
			locations: Object.fromEntries(nested_type_locations.map((location, index) => [`${index}:${location}`, true])),
		}).toEqual({
			count: 7,
			locations: {
				"0:boundaries.ts:2": true,
				"1:boundaries.ts:3": true,
				"2:boundaries.ts:4": true,
				"3:boundaries.ts:4": true,
				"4:nested.py:2": true,
				"5:nested.ts:1": true,
				"6:nested.ts:2": true,
			},
		});
	});

	test("accepts named aliases at generic boundaries", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"accepted-types.ts": [
					"type ImporterNameBuckets = Map<string, Result[]>;",
					"type ImporterBuckets = Map<string, ImporterNameBuckets>;",
					"type ResultBatch = Array<Result>;",
					"type Stored = Promise<ResultBatch>;",
					"type Direct = Promise<Result>;",
				].join("\n"),
				"accepted-types.py": [
					"from typing import Callable",
					"def load(value: dict[str, ResultBatch]) -> None:",
					"    return None",
					"def subscribe(callback: Callable[[Owner, Value], None]) -> None:",
					"    return None",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const nested_type_locations = violations
			.filter((item) => item.rule_id() === "nested-generic-type")
			.map((item) => `${item.file()}:${item.line()}`);

		expect(nested_type_locations).toEqual([]);
	});
});
