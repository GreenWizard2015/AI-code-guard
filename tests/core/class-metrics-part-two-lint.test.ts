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

describe("additional class metrics rules", () => {
	test("detects TypeScript dictionary returns, nested classes, and procedural names", () => {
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
				"dictionary.ts": [
					"type ProfileData = { name: string; serialize(): string; };",
					"type ProfileAlias = ProfileData; type ProfileAliasTwo = ProfileAlias;",
					'function build_profile(): ProfileData { return { name: "Ada" }; }',
					'function build_alias(): ProfileAliasTwo { return { name: "Ada" }; }',
					'const build_arrow = (): ProfileAliasTwo => ({ name: "Ada", serialize() { return "Ada"; } });',
					'function build_text(): string { return "Ada"; }',
					"namespace Dictionaries { export type NestedProfile = { name: string; serialize(): string; }; }",
					'function build_nested(): Dictionaries.NestedProfile { return { name: "Ada" }; }',
					'function build_wrapped(): Promise<ProfileData> { return Promise.resolve({ name: "Ada", serialize() { return "Ada"; } }); }',
					"type NullableProfile = { serialize(): string; }; function build_nullable(): NullableProfile | undefined { return undefined; }",
					"class Counted { constructor() {} run() { return 1; } }",
					"function outer(): void { class Nested {} new Nested(); }",
					"class JsonParser { private schema: JsonSchema; constructor(schema: JsonSchema) { this.schema = schema; } parse(text: string): string { return this.schema.parse(text); } }",
					"class JsonDocument { private text: string; constructor(text: string) { this.text = text; } value(): string { return this.text; } }",
					"class TypeScriptReferenceHelpers {} class JsonParsers {}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect({
			dictionary_returns: violations.filter((item) => item.rule_id() === "typescript-dictionary-return").length,
			nested_classes: violations.filter((item) => item.rule_id() === "nested-class").length,
			procedural_names: Object.fromEntries(
				violations.filter((item) => item.rule_id() === "procedural-class-name").map((item) => [item.message(), true]),
			),
			json_document: violations.filter((item) => item.message() === 'class name describes a job: "JsonDocument"')
				.length,
		}).toEqual({
			dictionary_returns: 6,
			nested_classes: 1,
			procedural_names: expect.objectContaining({
				'class name describes a job: "JsonParser"': true,
				'class name describes a job: "TypeScriptReferenceHelpers"': true,
				'class name describes a job: "JsonParsers"': true,
			}),
			json_document: 0,
		});
	});

	test("applies procedural class-name metrics consistently to Python", () => {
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
				"names.py": [
					"class JsonParser:",
					"    def __init__(self, schema):",
					"        self.schema = schema",
					"    def parse(self, text: str) -> str:",
					"        return self.schema.parse(text)",
					"class JsonDocument:",
					"    def __init__(self, text: str):",
					"        self.text = text",
					"    def value(self) -> str:",
					"        return self.text",
					"class JsonValidators: pass",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect({
			procedural_names: Object.fromEntries(
				violations.filter((item) => item.rule_id() === "procedural-class-name").map((item) => [item.message(), true]),
			),
			json_document: violations.filter((item) => item.message() === 'class name describes a job: "JsonDocument"')
				.length,
		}).toEqual({
			procedural_names: expect.objectContaining({
				'class name describes a job: "JsonParser"': true,
				'class name describes a job: "JsonValidators"': true,
			}),
			json_document: 0,
		});
	});
});
