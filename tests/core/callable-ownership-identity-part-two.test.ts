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

describe("callable ownership lexical identity", () => {
	test("keeps unknown local and destructured receivers unrelated to outer instances", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const first_service = "export class Service { public execute(): number { return 1; } }";
		const second_service = "export class Service { public execute(): number { return 2; } }";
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
				"first.ts": first_service,
				"second.ts": second_service,
				"unknown-local.ts": [
					"import { Service as First } from './first';",
					"const client = new First();",
					"function get_client(): any { return undefined; }",
					"function run(): void { const client = get_client(); client.execute(); }",
				].join("\n"),
				"unknown-destructured.ts": [
					"import { Service as First } from './first';",
					"const client = new First();",
					"function run(value: { client: any }): void { const { client } = value; client.execute(); }",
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

	test("resolves constructor identity across annotations and receiver updates", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const first_service = "export class Service { public execute(): number { return 1; } }";
		const second_service = "export class Service { public execute(): number { return 2; } }";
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
				"first.ts": first_service,
				"second.ts": second_service,
				"variable-annotation.ts": [
					"import { Service as First } from './first';",
					"import { Service as Second } from './second';",
					"const client: First = new Second();",
					"client.execute();",
				].join("\n"),
				"parameter-annotation.ts": [
					"import { Service as First } from './first';",
					"import { Service as Second } from './second';",
					"function use(client: First = new Second()): number { return client.execute(); }",
					"use();",
				].join("\n"),
				"block-reassignment.ts": [
					"import { Service as First } from './first';",
					"import { Service as Second } from './second';",
					"function run(): number { let client = new First(); client = new Second(); return client.execute(); }",
				].join("\n"),
				"nested-reassignment.ts": [
					"import { Service as First } from './first';",
					"import { Service as Second } from './second';",
					"let client = new First();",
					"function run(): number { client = new Second(); return client.execute(); }",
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
		).toEqual(["first.ts"]);
	});

	test("keeps instance identity through repeated bindings, catch scopes, and aliases", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const first_service = "export class Service { public execute(): number { return 1; } }";
		const second_service = "export class Service { public execute(): number { return 2; } }";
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
				"first.ts": first_service,
				"second.ts": second_service,
				"repeated-local.ts": [
					"import { Service as First } from './first'; import { Service as Second } from './second';",
					"function first_call(): number { const client = new First(); return client.execute(); }",
					"function second_call(): void { const client = new Second(); }",
				].join("\n"),
				"repeated-block.ts": [
					"import { Service as First } from './first'; import { Service as Second } from './second';",
					"function run(): void { { const client = new First(); client.execute(); } { const client = new Second(); } }",
				].join("\n"),
				"catch-binding.ts": [
					"import { Service as First } from './first';",
					"function run(): number {",
					"  const client = new First();",
					"  try { throw 0; } catch (client) { client; }",
					"  return client.execute();",
					"}",
				].join("\n"),
				"local-alias.ts": [
					"import { Service as First } from './first';",
					"const original = new First(); const copy = original; copy.execute();",
				].join("\n"),
				"outer-alias.ts": [
					"import { Service as First } from './first';",
					"import { Service as Second } from './second';",
					"const original = new First();",
					"function run(): number { let client = new Second(); client = original; return client.execute(); }",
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
		).toEqual(["second.ts"]);
	});
});
