import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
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
import { describe, expect, test } from "@jest/globals";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { TestFixture } from "tests/core/test-fixture";

describe("coding-lint callable usage - typed ownership", () => {
	test("resolves methods through destructured typed class properties", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: process.cwd(),
			}),
			{
				"source.ts": ["export class Service {", "  once() { return 1; }", "}"].join("\n"),
				"caller.ts": [
					"import { Service } from './source';",
					"interface Parts { renderer: Service; }",
					"class Container {",
					"  private readonly runtime: Parts;",
					"  constructor(runtime: Parts) { this.runtime = runtime; }",
					"  run(): void {",
					"    const { renderer } = this.runtime;",
					"    renderer.once();",
					"  }",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.some((violation) => violation.message().includes('method "Service.once" is used'))).toBe(false);
	});
	test("keeps imported classes with the same name bound to their defining module", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: process.cwd(),
			}),
			{
				"first.ts": ["export class Worker {", "  run(): void {}", "}"].join("\n"),
				"second.ts": ["export class Worker {", "  run(): void {}", "}"].join("\n"),
				"caller.ts": ["import { Worker } from './first';", "new Worker().run();"].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.some((violation) =>
				violation.message().includes('method "Worker.run" has insufficient production usage (found 0'),
			),
		).toBe(true);
	});
	test("counts methods bound after typed object destructuring", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: process.cwd(),
			}),
			{
				"source.ts": [
					"export class Service {",
					"  once() {}",
					"}",
					"export class OtherService {",
					"  once() {}",
					"}",
				].join("\n"),
				"controller.ts": [
					"import { Service } from './source';",
					"interface Options { service: Service; }",
					"function resolve_options(): Options {",
					"  return { service: new Service() };",
					"}",
					"const { service } = resolve_options();",
					"const callback = service.once.bind(service);",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.some((violation) =>
				violation.message().includes('method "Service.once" has insufficient production usage (found 0'),
			),
		).toBe(false);
	});
	test("keeps repeated parameter names scoped through nested callbacks", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: process.cwd(),
			}),
			{
				"source.ts": [
					"export class Composer {",
					"  submit() {}",
					"}",
					"export type ComposerState = { composer: Composer };",
					"export type OtherState = { value: string };",
				].join("\n"),
				"caller.ts": [
					"import { type ComposerState, type OtherState } from './source';",
					"function submit_composer(state: ComposerState): void {",
					"  const action = () => state.composer.submit();",
					"  action();",
					"}",
					"function read_value(state: OtherState): string {",
					"  return state.value;",
					"}",
					"submit_composer({ composer: { submit() {} } });",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.some((violation) => violation.message().includes('method "Composer.submit" is used'))).toBe(
			false,
		);
	});
});
