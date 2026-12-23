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
import { TYPEOF_CASES } from "tests/core/constants/ast_nodes/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("state access policy analysis", () => {
	test("does not treat typeof checks for distinct values as repeated checks", () => {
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
				"independent-typeof.ts": [
					"function is_cache_record(value: CacheRecord): boolean {",
					'  return typeof value.name === "string" && typeof value.owner === "string";',
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(violations.filter((item) => item.rule_id() === "typescript-typeof")).toHaveLength(0);
	});

	test("resolves static private keys without flagging safe prototype and closure uses", () => {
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
				"private-key-alias.ts": [
					"class Sample { private token = 1; }",
					"const sample = new Sample();",
					"const private_key = 'token';",
					"const value = sample[private_key];",
				].join("\n"),
				"private-array-key.ts": [
					"class Secret { private token: number = 1; }",
					'const private_keys = ["token"] as const;',
					"const read_token = (sample: Secret): number => sample[private_keys[0]];",
				].join("\n"),
				"private-object-key.ts": [
					"class Secret { private token = 1; }",
					"const sample = new Secret();",
					"const keys = { private_key: 'token' };",
					"const value = sample[keys.private_key];",
				].join("\n"),
				"dom-prototype-reference.ts": [
					"function set_value(element: HTMLInputElement, value: string): void {",
					"  let prototype: typeof HTMLInputElement.prototype = HTMLInputElement.prototype;",
					"  prototype = HTMLInputElement.prototype;",
					'  Object.getOwnPropertyDescriptor(prototype, "value");',
					"}",
				].join("\n"),
				"returned-closure.ts": [
					"function create_loader(): Loader {",
					"  const state = create_state();",
					"  const load = async (): Promise<string> => state.read();",
					"  return { load };",
					"}",
				].join("\n"),
				"single-typeof.ts": TYPEOF_CASES.single,
				"repeated-typeof.ts": TYPEOF_CASES.repeated,
				"aliased-typeof.ts": [
					"function is_text(value: unknown): boolean {",
					"  const same_value = value;",
					'  return typeof value === "string" && typeof same_value === "string";',
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const messages = violations.map((item) => item.message());
		expect({
			private_access: messages.filter(
				(message) => message === "private class members must not be accessed from outside their class",
			).length,
			prototype_construction: messages.includes("avoid prototype-based class construction"),
			temporary_assignments: messages.includes("avoid pointless temporary assignments"),
			repeated_typeof: messages.filter((message) => message === "avoid repeated typeof checks in business logic")
				.length,
		}).toEqual({ private_access: 3, prototype_construction: false, temporary_assignments: false, repeated_typeof: 4 });
	});

	test("detects callable feature checks only in conditional control flow across languages", () => {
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
				"callable-fallback.ts": [
					"function execute(service: Service): void {",
					'  if (typeof service.run !== "function") {',
					"    fallback();",
					"  }",
					'  if (typeof service.stop === "function") {',
					"    service.stop();",
					"  }",
					"}",
				].join("\n"),
				"callable-fallback.py": [
					"def execute(service: Service) -> None:",
					"    if not callable(service.run):",
					"        fallback()",
					"    if callable(service.stop):",
					"        service.stop()",
				].join("\n"),
				"callable-while.ts": [
					"interface Handler { run(): void; }",
					"declare const service: Handler;",
					'while (typeof service.run === "function") {',
					"  break;",
					"}",
				].join("\n"),
				"callable-while.py": [
					"class Handler:",
					"    def run(self) -> None:",
					"        pass",
					"handler = Handler()",
					"while callable(handler):",
					"    break",
				].join("\n"),
				"callable-wrapper.py": [
					"def execute(service: Service) -> None:",
					"    if bool(callable(service.other)):",
					"        service.other()",
				].join("\n"),
				"callable-value.ts": 'function accept(handler: Handler): boolean { return typeof handler === "function"; }',
				"callable-value.py": "def accept(handler: Handler) -> bool:\n    return callable(handler)",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const message = "avoid callable feature detection for project-owned interfaces";
		expect(violations.filter((item) => item.message() === message)).toHaveLength(7);
	});
});
