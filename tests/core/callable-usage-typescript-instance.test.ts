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

describe("coding-lint callable usage - typed ownership", () => {
	test("resolves methods through typed instance fields assigned in constructors", () => {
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
				"source.py": ["class Registry:", "    def list_names(self):", "        return []"].join("\n"),
				"transport.py": [
					"from source import Registry",
					"class Transport:",
					"    def __init__(self, registry: Registry):",
					"        self.registry = registry",
					"    def list(self):",
					"        return self.registry.list_names()",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.some((violation) => violation.message().includes('method "Registry.list_names"'))).toBe(false);
	});
	test("counts a concrete method call captured by a production callback", () => {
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
				"src/core/support/reporting/report_status.ts": [
					"export class ReportStatus {",
					"  public failed(): boolean { return true; }",
					"}",
					"export class OtherStatus {",
					"  public failed(): boolean { return false; }",
					"}",
				].join("\n"),
				"src/core/cli_application.ts": [
					"import { ReportStatus } from 'src/core/support/reporting/report_status';",
					"type StageTimer = { measure<T>(name: string, operation: () => T): T };",
					"export class CliApplication {",
					"  public failed(): boolean { return false; }",
					"  public project_result_status(stage_timer: StageTimer, violations: readonly string[]): boolean {",
					"    const report_status = new ReportStatus(violations);",
					"    return stage_timer.measure('process-result', () => report_status.failed());",
					"  }",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.some(
				(violation) =>
					violation.rule_id() === "unused-callable" &&
					violation.file() === "src/core/support/reporting/report_status.ts" &&
					violation.message().includes('method "ReportStatus.failed"'),
			),
		).toBe(false);
	});
	test("resolves methods through nested typed instance properties", () => {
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
				"inner.py": ["class Inner:", "    def entries(self):", "        return []"].join("\n"),
				"outer.py": [
					"from inner import Inner",
					"class Outer:",
					"    def __init__(self):",
					"        self.inner: Inner = Inner()",
					"    def use(self):",
					"        return self.inner.entries()",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.map((violation) => violation.message())).not.toContain(
			'method "Inner.entries" has insufficient production usage (found 0 other production files; candidate for removal/refactor)',
		);
	});
	test("counts calls dispatched through an imported interface contract", () => {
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
				"protocols.ts": ["export type ComposerSessionPort = { clear(): void; submit(): void };"].join("\n"),
				"session.ts": [
					"import type { ComposerSessionPort } from './protocols';",
					"export class ComposerSession {",
					"  clear(): void {}",
					"  submit(): void {}",
					"}",
				].join("\n"),
				"session_factory.ts": [
					"import { ComposerSession } from './session';",
					"import type { ComposerSessionPort } from './protocols';",
					"export class SessionFactory {",
					"  create(): ComposerSessionPort { return new ComposerSession(); }",
					"}",
				].join("\n"),
				"conversation.ts": [
					"import type { ComposerSessionPort } from './protocols';",
					"export function clear_composer(session: ComposerSessionPort, run: (action: () => void) => void): void {",
					"  run(() => session.clear());",
					"}",
				].join("\n"),
				"messenger.ts": [
					"import type { ComposerSessionPort } from './protocols';",
					"export function submit_message(session: ComposerSessionPort, run: (action: () => void) => void): void {",
					"  run(() => session.submit());",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations
				.filter((violation) => violation.rule_id() === "unused-callable")
				.map((violation) => violation.message())
				.filter(
					(message) => message.includes('"ComposerSession.clear"') || message.includes('"ComposerSession.submit"'),
				),
		).toEqual([]);
	});
	test("counts concrete methods used through an aliased shared contract", () => {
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
				"protocols.ts": [
					"export interface ValueStateContract<T> {",
					"  missing(): boolean;",
					"}",
					"export type ValueState<T> = ValueStateContract<T>;",
				].join("\n"),
				"present_value_state.ts": [
					"import type { ValueStateContract } from './protocols';",
					"export class PresentValueState<T> implements ValueStateContract<T> {",
					"  missing(): boolean { return false; }",
					"}",
				].join("\n"),
				"value_state_reader.ts": [
					"import type { ValueState } from './protocols';",
					"export function read_state<T>(state: ValueState<T>): boolean {",
					"  return state.missing();",
					"}",
				].join("\n"),
				"consumer.ts": [
					"import { PresentValueState } from './present_value_state';",
					"import { read_state } from './value_state_reader';",
					"export function read_present_state(): boolean {",
					"  return read_state(new PresentValueState('ready'));",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.some(
				(violation) =>
					violation.rule_id() === "unused-callable" && violation.message().includes('"PresentValueState.missing"'),
			),
		).toBe(false);
	});
	test("counts a concrete method call through a local instance alias when names collide", () => {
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
				"src/rules/target_rules.ts": [
					"export class TargetRules {",
					"  public constructor(declarations: object, aliases: object, adapters: object) {}",
					"  public rules(): string { return 'target'; }",
					"}",
				].join("\n"),
				"src/rules/other_rules.ts": [
					"export class OtherRules {",
					"  public rules(): string { return 'other'; }",
					"}",
				].join("\n"),
				"consumer.ts": [
					"import { TargetRules } from 'src/rules/target_rules';",
					"type RegistryContract = { register(rules: unknown, kinds: string[]): void };",
					"export class Registration {",
					"  private readonly _registry: RegistryContract;",
					"  public constructor(registry: RegistryContract) { this._registry = registry; }",
					"  public register(declarations: object, aliases: object, adapters: object): void {",
					"    const rule_composition = new TargetRules(declarations, aliases, adapters);",
					"    const class_rules = rule_composition.rules();",
					"    this._registry.register(class_rules, this.syntax_kinds());",
					"  }",
					"  public syntax_kinds(): string[] { return []; }",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.some(
				(violation) =>
					violation.rule_id() === "unused-callable" &&
					violation.file() === "src/rules/target_rules.ts" &&
					violation.message().includes('method "TargetRules.rules"'),
			),
		).toBe(false);
	});
});
