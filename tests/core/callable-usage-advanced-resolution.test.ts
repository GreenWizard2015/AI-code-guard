import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import "src/linting/composition/composition_model";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import "src/analysis/callable_usage/callable_usage";
import { join } from "node:path";
import { expect, test } from "@jest/globals";
import { STRUCTURAL_ALIAS_FILES } from "tests/core/constants/alias_analysis/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { TestFixture } from "tests/core/test-fixture";

describe("coding-lint callable usage rule", () => {
	test("keeps static and instance factory methods separate", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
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
				"first.ts": "export class First { execute(): number { return 1; } }",
				"second.ts": "export class Second { execute(): number { return 2; } }",
				"consumer.ts": [
					"import { First } from './first';",
					"import { Second } from './second';",
					"class Holder {",
					"  static create(): First { return new First(); }",
					"  create(): Second { return new Second(); }",
					"}",
					"const first = Holder.create();",
					"const second = new Holder().create();",
					"first.execute();",
					"second.execute();",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations
				.filter((violation) => violation.rule_id() === "unused-callable")
				.map((violation) => violation.file())
				.filter((file) => file === "first.ts" || file === "second.ts"),
		).toEqual([]);
	});

	test("resolves all references through one nested ownership graph", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());

		const violations = test_fixture.with_lint_request(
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
				"source.ts": [
					"export interface ReaderPort { read(): void; }",
					"export type ReaderState = { reader: ReaderPort };",
					"export class Reader {",
					"  read() {}",
					"}",
				].join("\n"),
				"one.ts": [
					"import type { ReaderState } from './source';",
					"declare const state: ReaderState;",
					"state.reader.read();",
					"state.reader.read();",
				].join("\n"),
				"two.ts": [
					"import type { ReaderState } from './source';",
					"declare const state: ReaderState;",
					"state.reader.read();",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.some((violation) => violation.message().includes('method "Reader.read"'))).toBe(false);
	});

	test("resolves methods called through imported singleton instances", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());

		const violations = test_fixture.with_lint_request(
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
				"tools.ts": [
					"export class Tools {",
					"  normalize() { return 1; }",
					"}",
					"export const TOOLS = new Tools();",
				].join("\n"),
				"one.ts": ["import { TOOLS } from './tools';", "TOOLS.normalize();"].join("\n"),
				"two.ts": ["import { TOOLS } from './tools';", "TOOLS.normalize();"].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.some((violation) => violation.message().includes('method "Tools.normalize" is used'))).toBe(
			false,
		);
	});

	test("resolves constructor properties and structural type aliases", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());

		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			STRUCTURAL_ALIAS_FILES,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.some((violation) =>
				/method "(Dependency\.run|Consumer\.execute|Panel\.execute)" is used/.test(violation.message()),
			),
		).toBe(false);
	});

	test("counts calls through a typed matcher field as production usage", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const files = {
			"matcher.ts": [
				"export interface MatcherContract { match_candidate(value: string): boolean; }",
				"export class Matcher implements MatcherContract {",
				"  match_candidate(value: string): boolean { return value.length > 0; }",
				"}",
			].join("\n"),
			"pattern.ts": [
				"import { Matcher } from './matcher';",
				"import type { MatcherContract } from './matcher';",
				"export type Pattern = { matcher: MatcherContract };",
				"export const pattern: Pattern = { matcher: new Matcher() };",
			].join("\n"),
			"consumer.ts": [
				"import { pattern } from './pattern';",
				"export function ignored(value: string): boolean {",
				"  return pattern.matcher.match_candidate(value);",
				"}",
			].join("\n"),
		};
		const analysis = test_fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			files,
			(production_lint_configuration, options, mode) => {
				const lint_execution = production_lint_configuration.lint_report(options, mode);
				const consumer_references = lint_execution.context.source_record(join(options.repo_root, "consumer.ts"))
					.normalized_ast.references;
				const references = consumer_references.call_references.filter(
					(reference) => reference.name === "match_candidate",
				);
				return { references, violations: lint_execution.report.violations };
			},
		);

		expect({
			references: analysis.references.map((reference) => reference.name),
			method_violations: analysis.violations.filter(
				(violation) =>
					(violation.rule_id() === "test-only-usage" || violation.rule_id() === "unused-callable") &&
					violation.message().includes("Matcher.match_candidate"),
			),
		}).toEqual({ references: ["match_candidate"], method_violations: [] });
	});
});
