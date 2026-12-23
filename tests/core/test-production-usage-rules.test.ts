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

describe("production usage requirements for tests", () => {
	test("recognizes only direct lint calls in TestFixture request callbacks", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const lint_configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: process.cwd(),
		});
		const violations = fixture.with_lint_request(
			lint_configuration,
			{
				"src/lint_run_configuration.ts": "export class LintRunConfiguration {}",
				"tests/core/test-fixture.ts": [
					"type LintConfiguration = { lint_report(options: object, mode: object): { report: { violations: unknown[] } } };",
					"export class TestFixture {",
					"  public constructor(_mapper: object) {}",
					"  public lint_configuration(): LintConfiguration { return { lint_report: () => ({ report: { violations: [] } }) }; }",
					"  public with_lint_request<T>(configuration: LintConfiguration, _files: object, callback: (configuration: LintConfiguration, options: object, mode: object) => T): T {",
					"    return callback(configuration, {}, {});",
					"  }",
					"  public with_shared_lint_request<T>(configuration: LintConfiguration, _files: object, callback: (configuration: LintConfiguration, options: object, mode: object) => T): T {",
					"    return callback(configuration, {}, {});",
					"  }",
					"  public collect_fixture_execution(_files: object): { report: { violations: unknown[] } } { return { report: { violations: [] } }; }",
					"}",
				].join("\n"),
				"tests/src/lint_request_callback.test.ts": [
					"import { LintRunConfiguration } from 'src/lint_run_configuration';",
					"import { TestFixture } from '../core/test-fixture';",
					"describe('lint request callback usage', () => {",
					"test('uses lint report in the request callback', () => {",
					"  const fixture = new TestFixture({});",
					"  const configuration = fixture.lint_configuration();",
					"  expect(configuration).toBeInstanceOf(LintRunConfiguration);",
					"  const execution = fixture.with_lint_request(configuration, {}, (production_lint_configuration, options, mode) =>",
					"    production_lint_configuration.lint_report(options, mode));",
					"  expect(execution.report.violations).toEqual([]);",
					"});",
					"test('uses lint report in the shared request callback', () => {",
					"  const fixture = new TestFixture({});",
					"  const configuration = fixture.lint_configuration();",
					"  const execution = fixture.with_shared_lint_request(configuration, {}, (production_lint_configuration, options, mode) =>",
					"    production_lint_configuration.lint_report(options, mode));",
					"  expect(execution.report.violations).toEqual([]);",
					"});",
					"test('uses lint report inside an inline map callback', () => {",
					"  const fixture = new TestFixture({});",
					"  const configuration = fixture.lint_configuration();",
					"  const results = [1, 2].map((item) => fixture.with_lint_request(configuration, { item }, (production_lint_configuration, options, mode) =>",
					"    production_lint_configuration.lint_report(options, mode)));",
					"  expect(results.map((result) => result.report.violations)).toEqual([[], []]);",
					"});",
					"test('does not count lint execution inside a local helper', () => {",
					"  const fixture = new TestFixture({});",
					"  const configuration = fixture.lint_configuration();",
					"  const run_request = () => fixture.with_lint_request(configuration, {}, (production_lint_configuration, options, mode) =>",
					"    production_lint_configuration.lint_report(options, mode));",
					"  expect(run_request()).toBeDefined();",
					"});",
					"test('does not count helper-owned lint execution', () => {",
					"  const fixture = new TestFixture({});",
					"  const execution = fixture.collect_fixture_execution({});",
					"  expect(execution).toBeDefined();",
					"});",
					"});",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const usage_violations = violations.filter((item) => item.rule_id() === "test-production-usage");

		expect({
			count: usage_violations.length,
			files: usage_violations.map((item) => item.file()),
		}).toEqual({
			count: 2,
			files: ["tests/src/lint_request_callback.test.ts", "tests/src/lint_request_callback.test.ts"],
		});
	});

	test("requires direct use of imported production behavior in every test", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const lint_configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: process.cwd(),
		});
		const violations = fixture.with_lint_request(
			lint_configuration,
			{
				"src/message_parser.ts": [
					"export class MessageParser {",
					"  public parse(text: string): string { return text; }",
					"}",
				].join("\n"),
				"src/message_parser.py": [
					"class MessageParser:",
					"    def parse(self, text: str) -> str:",
					"        return text",
				].join("\n"),
				"tests/support/message_parser.ts": [
					"export class MessageParser {",
					"  public parse(text: string): string { return text; }",
					"}",
				].join("\n"),
				"tests/support/message_parser.test.ts": [
					"import { MessageParser } from './message_parser';",
					"describe('MessageParser', () => {",
					"  test('uses only a test helper', () => {",
					"    expect(new MessageParser().parse('value')).toBe('value');",
					"  });",
					"});",
				].join("\n"),
				"tests/src/message_parser.test.ts": [
					"import { MessageParser } from 'src/message_parser';",
					"describe('MessageParser', () => {",
					"  test('uses production parser', () => {",
					"    const result = new MessageParser().parse('value');",
					"    expect(result).toBe('value');",
					"  });",
					"  test('does not use production parser', () => {",
					"    expect(true).toBe(true);",
					"  });",
					"});",
				].join("\n"),
				"tests/src/message_parser_helper.test.ts": [
					"import { MessageParser } from 'src/message_parser';",
					"function create_fixture(): MessageParser { return new MessageParser(); }",
					"describe('MessageParser', () => {",
					"  test('does not hide production construction in a helper', () => {",
					"    const parser = create_fixture();",
					"    expect(parser.parse('value')).toBe('value');",
					"  });",
					"});",
				].join("\n"),
				"tests/src/message_parser_setup.test.ts": [
					"import { MessageParser } from 'src/message_parser';",
					"let parser: MessageParser;",
					"beforeEach(() => { parser = new MessageParser(); });",
					"describe('MessageParser', () => {",
					"  test('does not hide production construction in setup', () => {",
					"    expect(parser.parse('value')).toBe('value');",
					"  });",
					"});",
				].join("\n"),
				"tests/src/message_parser_type_only.test.ts": [
					"import type { MessageParser } from 'src/message_parser';",
					"describe('type-only production import', () => {",
					"  test('does not count a type-only import as behavior', () => {",
					"    const parser_type: MessageParser | undefined = undefined;",
					"    expect(parser_type).toBeUndefined();",
					"  });",
					"});",
				].join("\n"),
				"tests/src/message_parser_side_effect.test.ts": [
					"import 'src/message_parser';",
					"describe('side-effect production import', () => {",
					"  test('does not count a side-effect import as behavior', () => {",
					"    expect(true).toBe(true);",
					"  });",
					"});",
				].join("\n"),
				"tests/src/test_message_parser.py": [
					"import unittest",
					"from src.message_parser import MessageParser",
					"class TestMessageParser(unittest.TestCase):",
					"    def test_parses(self) -> None:",
					"        result = MessageParser().parse('value')",
					"        self.assertEqual(result, 'value')",
					"    def test_other_behavior(self) -> None:",
					"        self.assertTrue(True)",
				].join("\n"),
				"tests/src/test_message_parser_helper.py": [
					"import unittest",
					"from src.message_parser import MessageParser",
					"def create_fixture() -> MessageParser:",
					"    return MessageParser()",
					"class TestMessageParser(unittest.TestCase):",
					"    def test_parses(self) -> None:",
					"        parser = create_fixture()",
					"        self.assertEqual(parser.parse('value'), 'value')",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const usage_violations = violations.filter((item) => item.rule_id() === "test-production-usage");
		expect({
			count: usage_violations.length,
			files: Object.fromEntries(usage_violations.map((item) => [item.file(), true])),
		}).toEqual({
			count: 8,
			files: {
				"tests/src/message_parser.test.ts": true,
				"tests/src/message_parser_helper.test.ts": true,
				"tests/src/message_parser_setup.test.ts": true,
				"tests/src/message_parser_type_only.test.ts": true,
				"tests/src/message_parser_side_effect.test.ts": true,
				"tests/src/test_message_parser.py": true,
				"tests/src/test_message_parser_helper.py": true,
				"tests/support/message_parser.test.ts": true,
			},
		});
	});

	test("accepts direct behavioral assertions in both supported test languages", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const lint_configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: process.cwd(),
		});
		const violations = fixture.with_lint_request(
			lint_configuration,
			{
				"tsconfig.json": JSON.stringify({
					compilerOptions: {
						baseUrl: ".",
						paths: { "src/scripts/webpage/*": ["scripts/webpage/src/*"] },
					},
				}),
				"src/message_parser.ts": [
					"export class MessageParser {",
					"  public parse(text: string): string { return text.trim(); }",
					"}",
				].join("\n"),
				"src/message_parser.py": [
					"class MessageParser:",
					"    def parse(self, text: str) -> str:",
					"        return text.strip()",
				].join("\n"),
				"src/default_message_parser.ts": [
					"export default class DefaultMessageParser {",
					"  public parse(text: string): string { return text.trim(); }",
					"}",
				].join("\n"),
				"src/namespace_message_parser.ts": [
					"export function parse_message(text: string): string { return text.trim(); }",
				].join("\n"),
				"tests/src/message_parser.test.ts": [
					"import { MessageParser } from 'src/message_parser';",
					"test('trims input', () => {",
					"  expect(new MessageParser().parse(' value ')).toBe('value');",
					"});",
				].join("\n"),
				"tests/src/test_message_parser.py": [
					"import unittest",
					"from src.message_parser import MessageParser",
					"class TestMessageParser(unittest.TestCase):",
					"    def test_trims_input(self) -> None:",
					"        parser = MessageParser()",
					"        self.assertEqual(parser.parse(' value '), 'value')",
				].join("\n"),
				"scripts/webpage/src/page-snapshot-reader.ts": [
					"export class PageSnapshotReader {",
					"  public loading_markers(): boolean { return true; }",
					"}",
				].join("\n"),
				"tests/scripts/webpage/page-snapshot-reader.test.ts": [
					"import { PageSnapshotReader } from 'src/scripts/webpage/page-snapshot-reader';",
					"test('reads loading markers', () => {",
					"  const reader = new PageSnapshotReader();",
					"  expect(reader.loading_markers()).toBe(true);",
					"});",
				].join("\n"),
				"tests/src/default_message_parser.test.ts": [
					"import DefaultMessageParser from 'src/default_message_parser';",
					"describe('DefaultMessageParser', () => {",
					"  test('accepts a default production class import', () => {",
					"    const parser = new DefaultMessageParser();",
					"    expect(parser.parse(' value ')).toBe('value');",
					"  });",
					"});",
				].join("\n"),
				"tests/src/namespace_message_parser.test.ts": [
					"import * as MessageParsing from 'src/namespace_message_parser';",
					"describe('namespace production import', () => {",
					"  test('accepts a namespace production function import', () => {",
					"    expect(MessageParsing.parse_message(' value ')).toBe('value');",
					"  });",
					"});",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(violations.filter((item) => item.rule_id() === "test-production-usage")).toEqual([]);
	});
});
