import "src/linting/composition/composition_model";
import "src/analysis/callable_usage/callable_usage";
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
import { AWAITED_RETURN_FILES, EXPORT_USAGE_FILES } from "tests/core/constants/callable_usage/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("callable usage alias boundary resolution", () => {
	test("counts calls through a structural protocol for the concrete method", () => {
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
				reporting_root: PROJECT_ROOT,
			}),
			{
				"port.ts": "export type ServicePort = { run(): void; }",
				"service.ts":
					"import type { ServicePort } from './port'; export class Service implements ServicePort { run(): void {} }",
				"one.ts": [
					"import type { ServicePort } from './port';",
					"export function use(service: ServicePort): void { service.run(); }",
				].join("\n"),
				"two.ts": [
					"import type { ServicePort } from './port';",
					"export function use_again(service: ServicePort): void { service.run(); }",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const has_unused_service_method = violations.some((violation) => {
			if (violation.rule_id() !== "unused-callable") {
				return false;
			}
			return violation.message().includes('method "Service.run" has insufficient production usage');
		});
		expect(has_unused_service_method).toBe(false);
	});
	test("tracks method calls through fluent instance aliases", () => {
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
				reporting_root: PROJECT_ROOT,
			}),
			{
				"source.ts": [
					"export class Merger {",
					"  add_all(): this { return this; }",
					"  build() { return {}; }",
					"}",
				].join("\n"),
				"one.ts": [
					"import { Merger } from './source';",
					"const merger = new Merger();",
					"const configured = merger.add_all();",
					"configured.build();",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.map((violation) => violation.message())).not.toContain(
			'method "Merger.build" has insufficient production usage (found 1 other production file; candidate for removal/refactor)',
		);
	});
	test("does not use exports as callable usage exemptions", () => {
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
				reporting_root: PROJECT_ROOT,
			}),
			{ ...EXPORT_USAGE_FILES.typescript, ...EXPORT_USAGE_FILES.python },
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const typescriptViolations = violations.filter((violation) => violation.file() === "source.ts");
		const pythonViolations = violations.filter((violation) => violation.file() === "source.py");
		const expected_usage_messages = [
			'function "public_function" has insufficient production usage (found 0 other production files; candidate for removal/refactor)',
			'method "PublicService.run" has insufficient production usage (found 0 other production files; candidate for removal/refactor)',
		];

		expect({
			typescript: typescriptViolations.map((violation) => violation.message()),
			python: pythonViolations.map((violation) => violation.message()),
		}).toEqual({
			typescript: expect.arrayContaining(expected_usage_messages),
			python: expect.arrayContaining(expected_usage_messages),
		});
	});
	test("resolves awaited imported return types without mixing same-named methods", () => {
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
				reporting_root: PROJECT_ROOT,
			}),
			AWAITED_RETURN_FILES,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const messages = violations.map((violation) => violation.message());
		expect({
			raw_used: messages.includes(
				'method "DomElement.raw" has insufficient production usage (found 1 other production file; candidate for removal/refactor)',
			),
			text_unused: messages.includes(
				'method "DomElement.text" has insufficient production usage (found 0 other production files; candidate for removal/refactor)',
			),
			text_used: messages.includes(
				'method "DomElement.text" has insufficient production usage (found 1 other production file; candidate for removal/refactor)',
			),
			other_used: messages.includes(
				'method "OtherElement.text" has insufficient production usage (found 1 other production file; candidate for removal/refactor)',
			),
		}).toEqual({ raw_used: false, text_unused: true, text_used: false, other_used: false });
	});
});
