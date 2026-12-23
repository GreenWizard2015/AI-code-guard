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
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("conditional execution expression containers", () => {
	test("classifies conditional execution across expression contexts", () => {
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
				"optional-call-argument.ts": [
					"declare const item: { value: string } | undefined;",
					"declare function consume(value: string | undefined): void;",
					"consume(item?.value);",
				].join("\n"),
				"optional-data-read.ts": [
					"declare const item: { value: string } | undefined;",
					"const value = item?.value;",
				].join("\n"),
				"optional-element-read.ts": [
					"declare const item: { value: string } | undefined;",
					'const value = item?.["value"];',
				].join("\n"),
				"optional-boolean-call.ts": [
					"declare const item: { ready(): boolean } | undefined;",
					"const value = item?.ready();",
				].join("\n"),
				"optional-function-call.ts": [
					"declare const read: (() => string) | undefined;",
					"const value = read?.();",
				].join("\n"),
				"optional-chain.ts": [
					"interface Violation { message(): string; line(): number; }",
					"function inspect(violations: Violation[]): boolean {",
					"  const message = violations[0]?.message().includes('run');",
					"  const line = violations[0]?.line();",
					"  return message === '' || line === 0;",
					"}",
				].join("\n"),
				"await.ts":
					"async function run(): Promise<string> { const candidate = await (ready && load()); return candidate; }",
				"return.ts":
					"function load_value(): boolean { return true; }\nfunction use_value(ready: boolean): boolean { return ready && load_value(); }",
				"yield.ts":
					"function* run(): Generator<string, void, unknown> { const candidate = yield (ready && load()); return; }",
				"constructor.ts": "const candidate = new String(ready && load());",
				"spread.ts": "const candidate = consume(...[ready && load()]);",
				"property.ts": "const candidate = (ready && load())?.count;",
				"arrow-iife.ts": "const candidate = (() => ready && load())();",
				"function-iife.ts": "const candidate = (function () { return ready && load(); })();",
				"standalone.ts": [
					"declare function load(): void;",
					"declare function recover(): void;",
					"ready && load();",
					"ready || recover();",
					"ready ?? load();",
				].join("\n"),
				"destructured-parameter.ts": [
					"declare function load(): string;",
					"export function selected(ready: boolean, { value = ready && load() }: { value?: string | false } = {}): string | false {",
					"\treturn value;",
					"}",
				].join("\n"),
				"effectful-fallback.ts": [
					"declare const imports: readonly string[] | undefined;",
					"declare function discover_imports(): readonly string[];",
					"const paths = imports ?? discover_imports();",
				].join("\n"),
				"parenthesized-contexts.ts": [
					"declare const enabled: boolean;",
					"declare function load_text(): string;",
					"const assigned = ((enabled && load_text()));",
					"((enabled && load_text()));",
					"if (((enabled && load_text()))) {}",
					'const selected = ((enabled && load_text())) ? load_text() : "fallback";',
				].join("\n"),
				"state-predicates.ts": [
					"type State = { readonly test_file: boolean };",
					"class Context { state(): State { return { test_file: false }; } }",
					"class Rules {",
					"  private readonly context = new Context();",
					"  private hidden_property(): boolean { return false; }",
					"  private mutable_collection_field(): boolean { return false; }",
					"  check(): boolean {",
					"    if (this.context.state().source.test_file || this.hidden_property() || !this.mutable_collection_field()) {",
					"      return false;",
					"    }",
					"    return true;",
					"  }",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const conditional_locations = violations
			.filter((item) => item.rule_id() === "conditional-execution")
			.map((item) => `${item.file()}:${item.line()}`)
			.sort();
		const expected_conditional_locations = [
			"arrow-iife.ts:1",
			"await.ts:1",
			"constructor.ts:1",
			"destructured-parameter.ts:2",
			"effectful-fallback.ts:3",
			"function-iife.ts:1",
			"optional-boolean-call.ts:2",
			"optional-call-argument.ts:3",
			"optional-chain.ts:3",
			"optional-chain.ts:4",
			"optional-data-read.ts:2",
			"optional-element-read.ts:2",
			"optional-function-call.ts:2",
			"parenthesized-contexts.ts:3",
			"parenthesized-contexts.ts:4",
			"parenthesized-contexts.ts:5",
			"parenthesized-contexts.ts:6",
			"property.ts:1",
			"property.ts:1",
			"return.ts:2",
			"spread.ts:1",
			"standalone.ts:3",
			"standalone.ts:4",
			"standalone.ts:5",
			"yield.ts:1",
		];
		expect(conditional_locations).toEqual(expected_conditional_locations);
	});

	test("allows pure defaults and identity lookup fallbacks", () => {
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
				"pure-defaults.ts": [
					"declare const imports: readonly string[] | undefined;",
					"declare const options: { enabled: boolean } | undefined;",
					"const paths = imports ?? [];",
					"const settings = options ?? {};",
				].join("\n"),
				"lookup-fallback.ts": "const resolved = aliases.get(name) ?? name;",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const conditional_locations = violations
			.filter((item) => item.rule_id() === "conditional-execution")
			.map((item) => `${item.file()}:${item.line()}`);

		expect(conditional_locations).toEqual([]);
	});
});
