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

describe("rest union aliases", () => {
	test("resolves direct and nested namespace aliases", () => {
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
		const execution = fixture.with_lint_request(
			lint_configuration,
			{
				"named.ts": [
					"namespace ValueTypes {",
					"  export type CandidateValue = string | number;",
					"}",
					"function collect_named_namespace(...values: ValueTypes.CandidateValue[]): void {}",
				].join("\n"),
				"nested.ts": [
					"namespace ValueTypes {",
					"  export namespace Nested {",
					"    export type CandidateValue = string | number;",
					"  }",
					"}",
					"function collect_nested(...values: ValueTypes.Nested.CandidateValue[]): void {}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) => production_lint_configuration.lint_report(options, mode),
		);

		expect(
			execution.report.violations.filter((item) => item.rule_id() === "typescript-rest-union-contract"),
		).toHaveLength(2);
	});

	test("resolves imported union aliases", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const execution = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"types.ts": 'export type MetricViolationKind = "info" | "warning";\n',
				"collector.ts": [
					'import type { MetricViolationKind } from "./types";',
					"export function collect_kinds(...kinds: MetricViolationKind[]): void {}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) => production_lint_configuration.lint_report(options, mode),
		);

		expect(
			execution.report.violations.filter((item) => item.rule_id() === "typescript-rest-union-contract"),
		).toHaveLength(1);
	});

	test("expands shared nested aliases once during rest-union reachability", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const depth = 8;
		const aliases = [
			"type Layer0 = string;",
			...Array.from({ length: depth }, (_, index) => `type Layer${index + 1} = [Layer${index}, Layer${index}];`),
		];
		const source_lines = [...aliases, `export function consume(...values: Layer${depth}): void {}`];
		const source = source_lines.join("\n");
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const matching_violations = fixture
			.with_lint_request(
				new LintRunConfiguration({
					source_io: new SourceText(),
					file_io: new NodeFileIO(process.cwd()),
					ts_source_cache: new TypeScriptSourceFileCache(),
					python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
					worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
					project_context_adapters: project_context_adapters_1,
					reporting_root: PROJECT_ROOT,
				}),
				{ "shared-rest-aliases.ts": source },
				(production_lint_configuration, options, mode) =>
					production_lint_configuration.lint_report(options, mode).report.violations,
			)
			.filter((item) => item.rule_id() === "typescript-rest-union-contract").length;
		expect(matching_violations).toBe(0);
	});
});
