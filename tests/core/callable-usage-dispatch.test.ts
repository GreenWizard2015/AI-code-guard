import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import "src/linting/composition/composition_model";
import "src/analysis/callable_usage/callable_usage";
import { expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { TestFixture } from "tests/core/test-fixture";

describe("coding-lint callable usage rule", () => {
	test("counts an interface-dispatched production call to an implemented method", () => {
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
