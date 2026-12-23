import "src/linting/composition/composition_model";
import "src/analysis/callable_usage/callable_usage";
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
import { INTERFACE_PORT_FILES } from "tests/core/constants/architecture/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("callable usage import boundary resolution", () => {
	test("resolves instantiated class owners for duplicate method names", () => {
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
				"source.ts": [
					"export class First {",
					"  once() { return 1; }",
					"}",
					"export class Second {",
					"  once() { return 2; }",
					"}",
				].join("\n"),
				"one.ts": [
					"import { First } from './source';",
					"const first = new First();",
					"first.once();",
					"new First().once();",
				].join("\n"),
				"two.ts": [
					"import { First } from './source';",
					"const first = new First();",
					"first.once();",
					"new First().once();",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.some((violation) => violation.message().includes('method "First.once" is used'))).toBe(false);
	});
	test("counts source component traversal through duplicate method names", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"composition_graph_traversal.ts": [
					"export class CompositionGraphTraversal {",
					"  public source_components(): string[][] { return []; }",
					"}",
				].join("\n"),
				"composition_components.ts": [
					"import { CompositionGraphTraversal } from './composition_graph_traversal';",
					"export class CompositionComponents {",
					"  public source_components(): string[][] {",
					"    const traversal = new CompositionGraphTraversal();",
					"    return traversal.source_components();",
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
					violation.message().includes('method "CompositionGraphTraversal.source_components"'),
			),
		).toBe(false);
	});
	test("resolves constructed receiver aliases when method names collide", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"matcher.ts": [
					"export class CallableReferenceMatch {",
					"  public matches(): boolean { return true; }",
					"}",
					"export class OtherMatcher {",
					"  public matches(): boolean { return false; }",
					"}",
				].join("\n"),
				"matcher_caller.ts": [
					"import { CallableReferenceMatch } from './matcher';",
					"export class MatcherCaller {",
					"  public use_matcher(): boolean {",
					"    const match = new CallableReferenceMatch();",
					"    const alias = match;",
					"    return alias.matches();",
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
					violation.message().includes('method "CallableReferenceMatch.matches"'),
			),
		).toBe(false);
	});
	test("resolves interface ports and default injected instances", () => {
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
			INTERFACE_PORT_FILES,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect({
			effects: violations.some((violation) => violation.message().includes('method "Effects.click"')),
			waiter: violations.some((violation) => violation.message().includes('method "Waiter.wait"')),
			effects_zero: violations.some((violation) =>
				violation.message().includes('method "Effects.click" has insufficient production usage (found 0'),
			),
			waiter_zero: violations.some((violation) =>
				violation.message().includes('method "Waiter.wait" has insufficient production usage (found 0'),
			),
		}).toEqual({ effects: false, waiter: false, effects_zero: false, waiter_zero: false });
	});
});
