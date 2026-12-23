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
import { expect, test } from "@jest/globals";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { TestFixture } from "tests/core/test-fixture";

describe("coding-lint callable usage rule", () => {
	test("does not attribute calls to a same-name contract to another implementation file", () => {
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
});
