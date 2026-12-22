import "src/linting/composition/composition_model";
import "src/analysis/callable_usage/callable_usage";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { describe, expect, test } from "@jest/globals";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { TestFixture } from "tests/core/test-fixture";

	describe("coding-lint callable usage resolution - class boundaries", () => {
	test("counts a unique exact method target through a new receiver", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"assembly.ts": [
					"export class Assembly {",
					"  prepare_input(): string { return 'ready'; }",
					"}",
				].join("\n"),
				"other.ts": [
					"export class OtherAssembly {",
					"  prepare_input(): string { return 'other'; }",
					"}",
				].join("\n"),
				"caller.ts": [
					"import { Assembly } from './assembly';",
					"export function read_input(): string {",
					"  return new Assembly().prepare_input();",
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
					violation.message().includes('method "Assembly.prepare_input"'),
			),
		).toBe(false);
		expect(
			violations.some(
				(violation) =>
					violation.rule_id() === "unused-callable" &&
					violation.message().includes('method "OtherAssembly.prepare_input"'),
			),
		).toBe(true);
	});
	test("does not count an exact file target shared by duplicate method definitions", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"assemblies.ts": [
					"export class FirstAssembly {",
					"  prepare_input(): string { return 'first'; }",
					"}",
					"export class SecondAssembly {",
					"  prepare_input(): string { return 'second'; }",
					"}",
				].join("\n"),
				"caller.ts": [
					"import { FirstAssembly } from './assemblies';",
					"export function read_input(): string {",
					"  return new FirstAssembly().prepare_input();",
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
					violation.message().includes('method "FirstAssembly.prepare_input"'),
			),
		).toBe(false);
		expect(
			violations.some(
				(violation) =>
					violation.rule_id() === "unused-callable" &&
					violation.message().includes('method "SecondAssembly.prepare_input"'),
			),
		).toBe(true);
	});
	test("resolves methods shared by mixins through their concrete subclass", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{
				"target.py": ["class TargetMixin:", "    def resolve_target(self):", "        return None"].join("\n"),
				"caller.py": ["class CallMixin:", "    def call(self):", "        return self.resolve_target()"].join("\n"),
				"client.py": [
					"from caller import CallMixin",
					"from target import TargetMixin",
					"class Client(CallMixin, TargetMixin):",
					"    pass",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.some((violation) =>
				violation.message().includes('method "TargetMixin.resolve_target" has insufficient production usage (found 0'),
			),
		).toBe(false);
	});
});
