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

describe("object value analysis", () => {
	test("identifies callable object impostors and dynamic result shapes", () => {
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
				"fake-object.ts": [
					"export const CHAT_INPUT_TOOLS = {",
					"  getComposerInput: (input: HTMLElement) => input,",
					"  getComposerInputOrNull: (input: HTMLElement) => input,",
					"  isComposerEmpty: (input: HTMLElement) => !input.textContent,",
					"};",
					"const CONFIG = { timeoutMs: 1000, enabled: true };",
				].join("\n"),
				"parser.ts": [
					"const AGENT_PARSER = {",
					"  raise_task_error(payload: unknown): void { throw new Error(String(payload)); },",
					"};",
				].join("\n"),
				"callable-objects.ts": [
					"const run = () => {};",
					"const value = { run(input: string) { return input; } };",
					"const aliased = { run };",
					"const wrapped = { run: (function () {}) };",
				].join("\n"),
				"accessor.ts": ["const state = {", '  get name(): string { return "value"; },', "};"].join("\n"),
				"external-contract.ts": [
					'import type { TypeScriptConfigHostContract } from "external/types";',
					"const config_host: TypeScriptConfigHostContract = {",
					"  useCaseSensitiveFileNames: true,",
					"  readDirectory: () => [],",
					"  fileExists: () => true,",
					'  readFile: () => "source",',
					"};",
				].join("\n"),
				"global-process-launcher.ts": [
					'import { spawn, spawnSync } from "node:child_process";',
					'import type { PythonAstProcessLauncherContract } from "src/python_protocols";',
					"export const NODE_PYTHON_AST_PROCESS_LAUNCHER: PythonAstProcessLauncherContract = {",
					"  spawn(request) { return spawn(request.command, request.arguments_list, request.options); },",
					"  spawn_sync(request) { return spawnSync(request.command, request.arguments_list, request.options); },",
					"};",
				].join("\n"),
				"internal-contract.ts": [
					'import type { Contract } from "src/contracts";',
					"const service: Contract = { run() {} };",
				].join("\n"),
				"tests/callable-object.test.ts": ["const value = {", "  run(input: string) { return input; },", "};"].join(
					"\n",
				),
				"callable-options.ts": ["configure({", "  onStart() {},", "});"].join("\n"),
				"result-shapes.ts": [
					"declare const result: Result;",
					"result['structuredContent'];",
					"result[`unwrap_tool_result`];",
					'result[("structuredContent")];',
					'const shape_key = "structuredContent";',
					"const response = {};",
					"response[shape_key];",
					'response["structured" + "Content"];',
				].join("\n"),
				"result-shapes.py": ['shape_key = "structuredContent"', "response = {}", "value = response[shape_key]"].join(
					"\n",
				),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const fake_object_locations = violations
			.filter((item) => item.rule_id() === "typescript-fake-object")
			.map((item) => `${item.file()}:${item.line()}`);
		expect(fake_object_locations).toContain("fake-object.ts:1");
		expect({
			typescript_fake_objects: violations.filter((item) => item.rule_id() === "typescript-fake-object").length,
			process_launcher_fake_objects: violations.filter(
				(item) => item.file() === "global-process-launcher.ts" && item.rule_id() === "typescript-fake-object",
			).length,
			multiple_result_shapes: violations.filter(
				(item) => item.message() === "avoid inferring tool results from multiple shapes",
			).length,
		}).toEqual({
			typescript_fake_objects: 9,
			process_launcher_fake_objects: 1,
			multiple_result_shapes: 5,
		});
	});

	test("identifies callable object returns through aliases, spreads, and branches", () => {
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
				"contracts.ts": "export interface Contract { run(): void; }",
				"factory.ts": [
					"function create_tools() {",
					"  return {",
					"    async ask_thread(id: string, message: string) {",
					"      await submit_message(id, message);",
					"      return { id, submitted: true };",
					"    },",
					"  };",
					"}",
					"function create_alias(): Contract {",
					"  const value = { run() {} };",
					"  return value;",
					"}",
					"function create_spread(): Contract {",
					"  const service = { run() {} };",
					"  return { ...service };",
					"}",
					"function create_asserted_spread(): Contract {",
					"  const service = { run() {} };",
					"  return { ...(service as Contract) };",
					"}",
					"function create_inline_spread(): Contract { return { ...{ run() {} } }; }",
					"function create_conditional(use_first: boolean): Contract { return use_first ? { run() {} } : { run() {} }; }",
					"function create_logical(use_first: boolean): Contract { return (use_first && { run() {} }) || { run() {} }; }",
					"function create_nullish(existing: Contract | undefined): Contract { return existing ?? { run() {} }; }",
					"function create_comma(use_first: boolean): Contract { return (use_first, { run() {} }); }",
					"function create_object(): Contract { const { run } = { run() {} }; return { run }; }",
					"function create_array(): Contract { const [run] = [() => {}]; return { run }; }",
					"function create_nested(): Contract { const { service: { run } } = { service: { run() {} } }; return { run }; }",
					"function create_nested_spread(): Contract { const { service } = ({ service: { run() {} } }); return { ...service }; }",
					"function create_indexed(): Contract { return [{ run() {} }][0]; }",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const factory_fake_object_lines = violations
			.filter((item) => item.rule_id() === "typescript-fake-object" && item.file() === "factory.ts")
			.map((item) => item.line());
		expect({
			typescript_fake_object_count: violations.filter((item) => item.rule_id() === "typescript-fake-object").length,
			object_literal_return_count: violations.filter((item) => item.rule_id() === "typescript-object-literal-return")
				.length,
			fake_object_line_22_reported: factory_fake_object_lines.includes(22),
		}).toEqual({
			typescript_fake_object_count: 9,
			object_literal_return_count: 10,
			fake_object_line_22_reported: false,
		});
	});
});
