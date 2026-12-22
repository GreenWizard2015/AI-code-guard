import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import "src/linting/composition/composition_model";
import "src/analysis/callable_usage/callable_usage";
import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { TYPESCRIPT_USAGE_FILES } from "tests/core/constants/callable_usage/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { TestFixture } from "tests/core/test-fixture";

describe("coding-lint callable usage rule", () => {
	test("reports TypeScript functions and methods with no external production callers", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: process.cwd() }),
			{
				...TYPESCRIPT_USAGE_FILES,
				"isolated-source.ts": [
					"export function read_value(): number { return 1; }",
					"export class Service { read() { return 1; } other() { return 2; } }",
				].join("\n"),
				"tests/isolated-usage.test.ts": [
					"import { read_value, Service } from '../isolated-source';",
					"const service = new Service();",
					"read_value(); service.read();",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const existing_rule_violations = violations.filter(
			(violation) => !violation.rule_id().startsWith("responsibilities"),
		);
		const messages = existing_rule_violations.map((violation) => violation.message());
		const test_only_findings = violations
			.filter((violation) => violation.rule_id() === "test-only-usage")
			.map((violation) => `${violation.file()}:${violation.line()}: ${violation.message()}`)
			.sort();
		const isolated_unused_messages = violations
			.filter((violation) => violation.rule_id() === "unused-callable" && violation.file() === "isolated-source.ts")
			.map((violation) => violation.message());

		expect({
			usage_classification: {
				once: messages.includes(
					'function "once" has insufficient production usage (found 1 other production file; candidate for removal/refactor)',
				),
				test_only: messages.includes('function "testOnly" is referenced only from tests'),
				service_once: messages.includes(
					'method "Service.once" has insufficient production usage (found 1 other production file; candidate for removal/refactor)',
				),
				private_function: messages.some((message) => message.includes('function "_privateFunction" is used')),
				private_method: messages.some((message) => message.includes('method "Service.privateOnce" is used')),
				twice: messages.some((message) => message.includes('function "twice" is used')),
				service_twice: messages.some((message) => message.includes('method "Service.twice" is used')),
				info_only: existing_rule_violations.some((violation) => {
					if (!violation.message().includes('function "once"')) {
						return false;
					}
					return violation.rule_id() === "function-insufficient-usage";
				}),
			},
			test_only_finding_count: test_only_findings.length,
			isolated_unused_messages,
		}).toEqual({
			usage_classification: {
				once: false,
				test_only: true,
				service_once: false,
				private_function: false,
				private_method: false,
				twice: false,
				service_twice: false,
				info_only: false,
			},
			test_only_finding_count: 3,
			isolated_unused_messages: [
				'method "Service.other" has insufficient production usage (found 0 other production files; candidate for removal/refactor)',
			],
		});
		expect({
			count: test_only_findings.length,
			isolated_source_findings: test_only_findings.slice(0, 2),
			source_test_finding: test_only_findings[2],
		}).toEqual({
			count: 3,
			isolated_source_findings: [
				'isolated-source.ts:1: function "read_value" is referenced only from tests',
				'isolated-source.ts:2: method "Service.read" is referenced only from tests',
			],
			source_test_finding: 'source.ts:3: function "testOnly" is referenced only from tests',
		});
	});
	test("counts a production call through a locally constructed report instance when method names collide", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: process.cwd() }),
			{
				"src/core/support/reporting/performance_report.ts": [
					"export type PerformanceReportOptions = { root: string; durations: string[]; cache_statistics: string[]; };",
					"export class PerformanceReport {",
					"  public constructor(options: PerformanceReportOptions) {}",
					"  public markdown(): string { return 'report'; }",
					"}",
				"export class OtherReport {",
					"  public markdown(): string { return 'other'; }",
					"}",
				].join("\n"),
				"src/core/support/reporting/cli_result_reporter.ts": [
					"import { PerformanceReport } from 'src/core/support/reporting/performance_report';",
					"type StageTimer = { root(): string; durations(): string[]; cache_statistics(): string[]; };",
					"export class CliResultReporter {",
					"  public report_performance(stage_timer: StageTimer): string {",
					"    const performance_report = new PerformanceReport({ root: stage_timer.root(), durations: stage_timer.durations(), cache_statistics: stage_timer.cache_statistics() });",
					"    const performance_content = performance_report.markdown();",
					"    return performance_content;",
					"  }",
					"}",
				].join("\n"),
				"tests/core/performance_report.test.ts": [
					"import { PerformanceReport } from 'src/core/support/reporting/performance_report';",
					"test('renders a report', () => new PerformanceReport().markdown());",
				].join("\n"),
				"src/core/cli.ts": "export const IS_CLI_ENTRY = true;",
			},
			(configuration, options, mode) => configuration.lint_report(options, mode).report.violations,
			[],
			["src/core/cli.ts"],
		);

		expect(
			violations.filter(
				(violation) =>
					violation.rule_id() === "test-only-usage" &&
					violation.file() === "src/core/support/reporting/performance_report.ts" &&
					violation.message().includes("PerformanceReport.markdown"),
			),
		).toEqual([]);
	});
	test("counts CLI entry calls through a factory-returned application contract", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: process.cwd() }),
			{
				"src/core/types.ts": [
					"export interface CliProjectRunnerContract {",
					"  run_project(): void;",
					"}",
				].join("\n"),
				"src/core/cli_application.ts": [
					"import type { CliProjectRunnerContract } from './types';",
					"export class CliApplication implements CliProjectRunnerContract {",
					"  public run_project(): void {}",
					"}",
				].join("\n"),
				"src/core/cli_entry_invocation.ts": [
					"import { CliApplication } from './cli_application';",
					"import type { CliProjectRunnerContract } from './types';",
					"export class CliEntryInvocation {",
					"  public application(): CliProjectRunnerContract { return new CliApplication(); }",
					"}",
				].join("\n"),
				"src/core/cli.ts": [
					"#!/usr/bin/env node",
					"import { CliEntryInvocation } from './cli_entry_invocation';",
					"const invocation = new CliEntryInvocation();",
					"const cli = invocation.application();",
					"cli.run_project();",
				].join("\n"),
				"tests/core/cli_application.test.ts": [
					"import { CliApplication } from '../../src/core/cli_application';",
					"test('runs the application', () => new CliApplication().run_project());",
				].join("\n"),
			},
			(configuration, options, mode) => configuration.lint_report(options, mode).report.violations,
			[],
			["src/core/cli.ts"],
		);

		expect(
			violations.filter(
				(violation) =>
					violation.file() === "src/core/cli_application.ts" &&
					violation.rule_id() === "test-only-usage" &&
					violation.message().includes("CliApplication.run_project"),
			),
		).toEqual([]);
	});
	test("counts async CLI entry calls to invocation methods as production usage", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const adapters = adapter_fixture.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(adapters.typescript_ast_adapters.typescript),
				project_context_adapters: adapters,
				reporting_root: process.cwd(),
			}),
			{
				"src/core/constants.ts": "export const IS_CLI_ENTRY = true;",
				"src/core/cli_entry_invocation.ts": [
					"export type LintExitStatus = { readonly failed: boolean; };",
					"export class CliEntryInvocation {",
					"  public finish(status: LintExitStatus): void { if (status.failed) { return; } }",
					"  public test_only(): void {}",
					"}",
				].join("\n"),
				"src/core/other_invocation.ts": [
					"export class OtherInvocation {",
					"  private finish(): void {}",
					"  public run(): void { this.finish(); }",
					"}",
				].join("\n"),
				"src/core/cli.ts": [
					"import { CliEntryInvocation } from 'src/core/cli_entry_invocation';",
					"import { IS_CLI_ENTRY } from './constants';",
					"async function run_cli_entry(): Promise<void> {",
					"  const invocation = new CliEntryInvocation();",
					"  const status = await Promise.resolve({ failed: false });",
					"  invocation.finish(status);",
					"}",
					"if (IS_CLI_ENTRY) { await run_cli_entry(); }",
				].join("\n"),
				"tests/core/cli-entry-invocation.test.ts": [
					"import { CliEntryInvocation } from 'src/core/cli_entry_invocation';",
					"test('keeps the neighboring method test-only', () => new CliEntryInvocation().test_only());",
				].join("\n"),
			},
			(configuration, options, mode) => configuration.lint_report(options, mode).report.violations,
			[],
			["src/core/cli.ts"],
		);

		expect(
			violations.filter(
				(violation) =>
					violation.rule_id() === "unused-callable" &&
					violation.file() === "src/core/cli_entry_invocation.ts" &&
					violation.message().includes("CliEntryInvocation.finish"),
			),
		).toEqual([]);
		expect(
			violations.filter(
				(violation) =>
					violation.rule_id() === "test-only-usage" &&
					violation.file() === "src/core/cli_entry_invocation.ts" &&
					violation.message().includes("CliEntryInvocation.test_only"),
			),
		).toHaveLength(1);
	});
	test("counts an interface-dispatched production call to an implemented method", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: process.cwd() }),
			{
				"text_rules.ts": [
					"export interface TextRulesContract {",
					"  text_file_violations(file: string, text: string): string[];",
					"}",
					"export class NonEnglishSourceTextRules implements TextRulesContract {",
					"  public text_file_violations(file: string, text: string): string[] { return []; }",
					"}",
				].join("\n"),
				"text_project.ts": [
					"import type { TextRulesContract } from './text_rules';",
					"export class TextProject {",
					"  private readonly rules: TextRulesContract;",
					"  public constructor(rules: TextRulesContract) { this.rules = rules; }",
					"  public analyze(file: string, text: string): string[] { return this.rules.text_file_violations(file, text); }",
					"}",
				].join("\n"),
				"text_discovery.ts": [
					"import { NonEnglishSourceTextRules } from './text_rules';",
					"import { TextProject } from './text_project';",
					"export class TextDiscovery {",
					"  public project(): TextProject { return new TextProject(new NonEnglishSourceTextRules()); }",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(
			violations.filter(
				(violation) =>
					violation.rule_id() === "test-only-usage" &&
					violation.message().includes("NonEnglishSourceTextRules.text_file_violations"),
			),
		).toHaveLength(0);
	});
	test("counts constructor-wired contract calls as production usage", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: process.cwd() }),
			{
				"selector_contract.ts": ["export interface SelectorContract { select(): string; }"].join("\n"),
				"selector.ts": [
					"import type { SelectorContract } from './selector_contract';",
					"export class Selector implements SelectorContract {",
					"  public select(): string { return 'selected'; }",
					"}",
				].join("\n"),
				"consumer.ts": [
					"import type { SelectorContract } from './selector_contract';",
					"import { Selector } from './selector';",
					"export class Consumer {",
					"  private readonly selector: SelectorContract;",
					"  public constructor() { this.selector = new Selector(); }",
					"  public run(): string { return this.selector.select(); }",
					"}",
				].join("\n"),
				"tests/consumer.test.ts": [
					"import { Consumer } from '../consumer';",
					"test('runs the consumer', () => { new Consumer().run(); });",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.filter(
				(violation) =>
					["test-only-usage", "unused-callable"].includes(violation.rule_id()) &&
					violation.file() === "selector.ts" &&
					violation.message().includes("Selector.select"),
			),
		).toHaveLength(0);
	});
	test("counts methods called by a production document assembler", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: process.cwd() }),
			{
				"rule_section.ts": [
					"export class RuleSection {",
					"  public rule_id(): string { return 'rule'; }",
					"  public format(): string { return 'section'; }",
					"}",
				].join("\n"),
				"issue_document.ts": [
					"import { RuleSection } from './rule_section';",
					"export class IssueDocument {",
					"  public write(): string {",
					"    const sections: RuleSection[] = [new RuleSection()];",
					"    sections.sort((left, right) => left.rule_id().localeCompare(right.rule_id()));",
					"    const rendered: string[] = [];",
					"    for (const section of sections) { rendered.push(section.format()); }",
					"    return rendered.join('\\n');",
					"  }",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.filter(
				(violation) => violation.rule_id() === "unused-callable" && violation.file() === "rule_section.ts",
			),
		).toEqual([]);
	});
	test("keeps method-name ambiguity separate between TypeScript and Python", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: process.cwd() }),
			{
				"resource.ts": [
					"export type ResourceIdentity = { readonly path: string; };",
					"export interface ResourceOperationsContract { file_text(): string; }",
					"export type ResourceContract = ResourceIdentity & ResourceOperationsContract;",
					"export class Resource implements ResourceContract {",
					"  public readonly path = '';",
					"  public file_text(): string { return ''; }",
					"}",
					"export interface FileAccessContract { file(path: string): ResourceContract; }",
				].join("\n"),
				"first_reader.ts": [
					"import type { FileAccessContract } from './resource';",
					"export class FirstReader {",
					"  public constructor(private readonly io: FileAccessContract) {}",
					"  public read(path: string): string { return this.io.file(path).file_text(); }",
					"}",
				].join("\n"),
				"second_reader.ts": [
					"import type { FileAccessContract } from './resource';",
					"export class SecondReader {",
					"  public constructor(private readonly io: FileAccessContract) {}",
					"  public read(path: string): string { return this.io.file(path).file_text(); }",
					"}",
				].join("\n"),
				"same_method_name.py": "class Other:\n    def file_text(self) -> str:\n        return ''\n",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.filter(
				(violation) =>
					violation.rule_id() === "unused-callable" &&
					violation.file() === "resource.ts" &&
					violation.message().includes('method "Resource.file_text"'),
			),
		).toHaveLength(0);
	});

});
