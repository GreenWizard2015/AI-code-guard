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

describe("module API adapter protocol", () => {
	test("reports module API calls outside adapters in TypeScript and Python", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const project_context_adapters = project_context_adapters_1;
		const configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(project_context_adapters.node_path_adapter),
			worker_url_paths: new WorkerUrlPaths(
				(() => {
					const adapter_factory = new TypeScriptAstAdapters();
					const dependencies = adapter_factory.dependencies();
					return dependencies.typescript;
				})(),
			),
			project_context_adapters,
			reporting_root: process.cwd(),
		});
		const execution = fixture.with_lint_request(
			configuration,
			{
				"parser.ts": [
					"import ts from 'typescript';",
					"import { checks } from 'test-support';",
					"const typescript_api = ts;",
					"interface TypeScriptParseAdapterProtocol { parse(source: string): string; }",
					"class TypeScriptParser {",
					"  public parse(source: string) { return typescript_api.createSourceFile('source.ts', source, ts.ScriptTarget.Latest); }",
					"  public current() { return checks.ok(true); }",
					"}",
				].join("\n"),
				"parser-adapter.ts": [
					"import ts from 'typescript';",
					"interface ParserAdapterProtocol { parse(source: string): string; }",
					"class TsParserAdapter implements ParserAdapterProtocol {",
					"  public parse(source: string): string { return ts.createSourceFile('source.ts', source, ts.ScriptTarget.Latest).text; }",
					"}",
				].join("\n"),
				"parser.py": [
					"import ast",
					"from test_support import checks",
					"python_ast = ast",
					"class PythonParser:",
					"    def parse(self, source: str):",
					"        return python_ast.parse(source)",
					"    def current(self):",
					"        return checks.ok(True)",
				].join("\n"),
				"parser-adapter.py": [
					"import ast",
					"from typing import Protocol",
					"class ParserAdapterProtocol(Protocol):",
					"    def parse(self, source: str): ...",
					"class PythonParserAdapter(ParserAdapterProtocol):",
					"    def parse(self, source: str):",
					"        return ast.parse(source)",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) => production_lint_configuration.lint_report(options, mode),
		);
		const violations = execution.report.violations.filter((item) => item.rule_id() === "module-api-adapter-protocol");
		const parser_hint = violations
			.filter((item) => item.file() === "parser.ts")
			.map((item) => item.hint())
			.join("\n");
		const observations = {
			typescript_parser_reported: violations.some((item) => item.file() === "parser.ts"),
			python_parser_reported: violations.some((item) => item.file() === "parser.py"),
			typescript_call_site_listed: parser_hint.includes("parser.ts:6"),
			typescript_adapter_reported: violations.some((item) => item.file() === "parser-adapter.ts"),
			python_adapter_reported: violations.some((item) => item.file() === "parser-adapter.py"),
			proxy_rule_adapter_files: execution.report.violations
				.filter((item) => item.rule_id() === "proxy-callable")
				.filter((item) => ["parser-adapter.ts", "parser-adapter.py"].includes(item.file()))
				.map((item) => item.file()),
		};
		expect(observations).toEqual({
			typescript_parser_reported: true,
			python_parser_reported: true,
			typescript_call_site_listed: true,
			typescript_adapter_reported: false,
			python_adapter_reported: false,
			proxy_rule_adapter_files: [],
		});
	});

	test("groups imported VM APIs across import forms", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const execution = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"namespace-import.ts": [
					"import * as ast from 'node:vm';",
					"function run() { return ast.runInContext('', {}); }",
				].join("\n"),
				"default-import.ts": ["import ast from 'node:vm';", "function run() { return ast.runInContext('', {}); }"].join(
					"\n",
				),
				"named-import.ts": [
					"import { runInContext, type Context } from 'node:vm';",
					"function run(context: Context) { return runInContext('', context); }",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) => production_lint_configuration.lint_report(options, mode),
		);
		const vm_violations = execution.report.violations.filter(
			(item) => item.rule_id() === "module-api-adapter-protocol" && item.message().includes('"node:vm"'),
		);
		const vm_hint = vm_violations.map((item) => item.hint()).join("\n");
		expect({
			group_count: vm_violations.length,
			default_import_listed: vm_hint.includes("default-import.ts:2"),
			named_import_listed: vm_hint.includes("named-import.ts:2"),
			namespace_import_listed: vm_hint.includes("namespace-import.ts:2"),
		}).toEqual({
			group_count: 1,
			default_import_listed: true,
			named_import_listed: true,
			namespace_import_listed: true,
		});
	});

	test("ignores imported names shadowed by parameters and local bindings", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const execution = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"shadowed-api.ts": [
					"import fs from 'node:fs';",
					"import { readFileSync } from 'node:fs';",
					"function injected_module(fs: { readFileSync: (path: string) => string }, path: string) { return fs.readFileSync(path); }",
					"function injected_function(readFileSync: (path: string) => string, path: string) { return readFileSync(path); }",
					"function local_function(path: string) {",
					"  const readFileSync = (input: string) => input;",
					"  return readFileSync(path);",
					"}",
					"function imported_module(path: string) { return fs.readFileSync(path); }",
					"function imported_function(path: string) { return readFileSync(path); }",
					"function function_scoped_var(path: string) {",
					"  if (path) { var readFileSync = (input: string) => input; }",
					"  return readFileSync(path);",
					"}",
					"function loop_scoped_var(path: string) {",
					"  for (var readFileSync = (input: string) => input; path; ) { break; }",
					"  return readFileSync(path);",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) => production_lint_configuration.lint_report(options, mode),
		);
		const shadowed_violations = execution.report.violations.filter(
			(item) => item.rule_id() === "module-api-adapter-protocol" && item.file() === "shadowed-api.ts",
		);
		const hint_text = shadowed_violations.map((item) => item.hint()).join("\n");
		expect({
			reported_lines: shadowed_violations.map((item) => item.line()),
			imported_call_location_listed: hint_text.includes("shadowed-api.ts:10"),
		}).toEqual({ reported_lines: [9], imported_call_location_listed: true });
	});

	test("ignores test source files", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const execution = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"tests/test_module_api.py": [
					"import ast",
					"def test_parses_source():",
					"    assert ast.parse('value = 1') is not None",
				].join("\n"),
				"tests/module-api.test.ts": [
					"import ts from 'typescript';",
					"test('parses source', () => { expect(ts.createSourceFile('source.ts', '', ts.ScriptTarget.Latest)).toBeDefined(); });",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) => production_lint_configuration.lint_report(options, mode),
		);
		const module_api_files = execution.report.violations
			.filter((item) => item.rule_id() === "module-api-adapter-protocol")
			.map((item) => item.file());
		expect({
			python_test_reported: module_api_files.includes("tests/test_module_api.py"),
			typescript_test_reported: module_api_files.includes("tests/module-api.test.ts"),
		}).toEqual({ python_test_reported: false, typescript_test_reported: false });
	});

	test("ignores uppercase constants and internal enum types", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const execution = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"uppercase-constant.ts": [
					"import { UPPER_CAMEL_CASE } from 'test-support';",
					"function read_constant() { return UPPER_CAMEL_CASE(); }",
				].join("\n"),
				"internal-enum-type.ts": [
					"import { RuleParameterName } from 'src/types';",
					"function read_parameter_name(value: RuleParameterName) { return value; }",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) => production_lint_configuration.lint_report(options, mode),
		);
		const module_api_files = execution.report.violations
			.filter((item) => item.rule_id() === "module-api-adapter-protocol")
			.map((item) => item.file());
		expect({
			uppercase_constant_reported: module_api_files.includes("uppercase-constant.ts"),
			internal_enum_type_reported: module_api_files.includes("internal-enum-type.ts"),
		}).toEqual({ uppercase_constant_reported: false, internal_enum_type_reported: false });
	});
});
