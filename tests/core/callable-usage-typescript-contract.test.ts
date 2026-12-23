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
	test("counts protocol-injected production calls while retaining unused method findings", () => {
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
				"cache_contract.ts": [
					"export interface FakeObjectCacheContract {",
					"  clear(context: object): void;",
					"}",
				].join("\n"),
				"fake_object_cache.ts": [
					"import type { FakeObjectCacheContract } from './cache_contract';",
					"export class FakeObjectCache implements FakeObjectCacheContract {",
					"  clear(_context: object): void {}",
					"}",
				].join("\n"),
				"unused_cache_helper.ts": ["export class UnusedCacheHelper {", "  purge(): void {}", "}"].join("\n"),
				"object_return_analysis.ts": [
					"import type { FakeObjectCacheContract } from './cache_contract';",
					"export class ObjectReturnAnalysis {",
					"  constructor(private readonly cache: FakeObjectCacheContract) {}",
					"  append(): void { try {} finally { this.cache.clear({}); } }",
					"}",
				].join("\n"),
				"composition.ts": [
					"import { FakeObjectCache } from './fake_object_cache';",
					"import { ObjectReturnAnalysis } from './object_return_analysis';",
					"export function run_analysis(): void { new ObjectReturnAnalysis(new FakeObjectCache()).append(); }",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const callable_violations = violations.filter((violation) => violation.rule_id() === "unused-callable");

		const messages = callable_violations.map((violation) => violation.message());
		expect(messages.some((message) => message.includes('"FakeObjectCache.clear"'))).toBe(false);
		expect(messages.some((message) => message.includes('"UnusedCacheHelper.purge"'))).toBe(true);
	});
	test("counts methods called through an imported state-holder type", () => {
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
				"state.ts": [
					"export class StateData {",
					"  with_phase(phase: string): StateData { return new StateData(); }",
					"}",
				].join("\n"),
				"state_holder.ts": [
					"import type { StateData } from './state';",
					"export type StateHolder = { current: StateData };",
				].join("\n"),
				"transitions.ts": [
					"import type { StateHolder } from './state_holder';",
					"export class StateTransitions {",
					"  private readonly state: StateHolder;",
					"  constructor(state: StateHolder) { this.state = state; }",
					"  change(): void { this.state.current.with_phase('active'); }",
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
				.filter((message) => message.includes('"StateData.with_phase"')),
		).toEqual([]);
	});
});
