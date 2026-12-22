import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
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
import { describe, expect, test } from "@jest/globals";
import { STRUCTURAL_ALIAS_FILES } from "tests/core/constants/alias_analysis/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { TestFixture } from "tests/core/test-fixture";

describe("coding-lint callable usage rule", () => {
	test("does not attribute calls to a same-name contract to another implementation file", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{
				"implementation.ts": ["export class Worker {", "  run(): void {}", "}"].join("\n"),
				"contract.ts": "export interface Worker { run(): void; }",
				"first.ts": [
					"import type { Worker } from './contract';",
					"export function first(worker: Worker): void { worker.run(); }",
				].join("\n"),
				"second.ts": [
					"import type { Worker } from './contract';",
					"export function second(worker: Worker): void { worker.run(); }",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.some(
				(violation) => violation.rule_id() === "unused-callable" && violation.message().includes("Worker.run"),
			),
		).toBe(true);
	});

	test("still counts cross-file calls to a concrete class sharing a contract name", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{
				"implementation.ts": ["export class Worker {", "  run(): void {}", "}"].join("\n"),
				"contract.ts": "export interface Worker { run(): void; }",
				"first.ts": ["import { Worker } from './implementation';", "new Worker().run();"].join("\n"),
				"second.ts": ["import { Worker } from './implementation';", "new Worker().run();"].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.some(
				(violation) => violation.rule_id() === "unused-callable" && violation.message().includes("Worker.run"),
			),
		).toBe(false);
	});

	test("does not report methods implementing an interface declared in another file", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());

		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{
				"contract.ts": ["export interface ServicePort { run(): void; }"].join("\n"),
				"service.ts": [
					"import type { ServicePort } from './contract';",
					"export class Service implements ServicePort {",
					"  run() {}",
					"}",
				].join("\n"),
				"one.ts": ["import { Service } from './service';", "const service = new Service();", "service.run();"].join(
					"\n",
				),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.some((violation) => violation.message().includes('method "Service.run"'))).toBe(false);
	});

	test("resolves structural methods through nested port types", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());

		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{
				"source.ts": [
					"export interface AgentPort { load(): void; }",
					"export type Runtime = { agent: AgentPort };",
					"export class AgentService {",
					"  load() {}",
					"}",
				].join("\n"),
				"one.ts": [
					"import type { Runtime } from './source';",
					"declare const runtime: Runtime;",
					"runtime.agent.load();",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.some((violation) =>
				violation.message().includes('method "AgentService.load" has insufficient production usage (found 0'),
			),
		).toBe(false);
	});

	test("resolves methods through fields of imported classes", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());

		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{
				"leaf.ts": ["export class Leaf {", "  run(): void {}", "}"].join("\n"),
				"holder.ts": [
					"import type { Leaf } from './leaf';",
					"export class Holder {",
					"  readonly leaf: Leaf;",
					"  constructor(leaf: Leaf) {",
					"    this.leaf = leaf;",
					"  }",
					"}",
				].join("\n"),
				"caller.ts": [
					"import { Holder } from './holder';",
					"import { Leaf } from './leaf';",
					"const holder = new Holder(new Leaf());",
					"holder.leaf.run();",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.some((violation) =>
				violation
					.message()
					.includes('method "Leaf.run" has insufficient production usage (found 0 other production files'),
			),
		).toBe(false);
	});

	test("keeps factory results bound to their exported class file", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{
				"first.ts": [
					"export class Service { execute(): number { return 1; } }",
					"export function create(): Service { return new Service(); }",
				].join("\n"),
				"second.ts": "export class Service { execute(): number { return 2; } }",
				"consumer.ts": ["import { create } from './first';", "const client = create();", "client.execute();"].join(
					"\n",
				),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(
			violations
				.filter((violation) => violation.rule_id() === "unused-callable")
				.map((violation) => violation.file())
				.filter((file) => file === "first.ts" || file === "second.ts"),
		).toEqual(["second.ts"]);
	});

	test("keeps generic factory results bound to the outer class", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{
				"item.ts": "export class Item { execute(): number { return 1; } }",
				"box.ts": "export class Box<T> { execute(): number { return 2; } }",
				"factory.ts": [
					"import { Box } from './box';",
					"import { Item } from './item';",
					"export function create(): Box<Item> { return new Box<Item>(); }",
				].join("\n"),
				"consumer.ts": ["import { create } from './factory';", "const value = create();", "value.execute();"].join(
					"\n",
				),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations
				.filter((violation) => violation.rule_id() === "unused-callable")
				.map((violation) => violation.file())
				.filter((file) => file === "box.ts" || file === "item.ts"),
		).toEqual(["item.ts"]);
	});

	test("does not use an outer factory when a callable parameter shadows it", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{
				"first.ts": "export class First { execute(): number { return 1; } }",
				"second.ts": "export class Second { execute(): number { return 2; } }",
				"consumer.ts": [
					"import { First } from './first';",
					"import { Second } from './second';",
					"function create(): First { return new First(); }",
					"function run(create: () => Second): void {",
					"  const client = create();",
					"  client.execute();",
					"}",
					"run(() => new Second());",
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
		).toEqual(["first.ts", "second.ts"]);
	});

	test("keeps static and instance factory methods separate", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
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
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());

		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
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
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());

		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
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
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());

		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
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
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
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
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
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
