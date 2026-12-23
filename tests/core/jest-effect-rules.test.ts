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

describe("Jest setup and effect rules", () => {
	test("reports oversized setup hooks and unobserved asynchronous work", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const setup_calls = [
			"create_database();",
			"configure_transport();",
			"load_environment();",
			"register_routes();",
			"seed_users();",
			"seed_messages();",
			"connect_clients();",
			"configure_browser();",
			"configure_logger();",
			"configure_metrics();",
			"configure_clock();",
			"configure_randomness();",
			"configure_cleanup();",
			"configure_assertions();",
			"configure_retry();",
			"configure_observers();",
		]
			.map((line) => `    ${line}`)
			.join("\n");
		const fixture_source = [
			"describe('fixture', () => {",
			"  beforeEach(() => {",
			setup_calls,
			"  });",
			"  test('result', () => { expect(true).toBe(true); });",
			"});",
		].join("\n");
		const violations = fixture.with_lint_request(
			configuration,
			{
				"tests/fixture-complexity.test.ts": fixture_source,
				"tests/async-completion.test.ts": [
					"async function load_result(): Promise<number> { return 1; }",
					"describe('async completion', () => {",
					"  test('misses completion', async () => {",
					"    load_result();",
					"    expect(true).toBe(true);",
					"  });",
					"  test('observes completion', async () => {",
					"    await load_result();",
					"    expect(true).toBe(true);",
					"  });",
					"});",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect({
			fixture_complexity: violations.filter((item) => item.rule_id() === "fixture-complexity").length,
			unasserted_async: violations.filter((item) => item.rule_id() === "unasserted-async-completion").length,
		}).toEqual({ fixture_complexity: 1, unasserted_async: 1 });
	});

	test("ignores effects hidden in uncalled helpers and respects shadowed declarations", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"tests/deferred-effects.test.ts": [
					"async function load_result(): Promise<number> { return 1; }",
					"const cache = new Map<string, number>();",
					"describe('deferred effects', () => {",
					"\ttest('first', async () => {",
					"\t\tfunction unused_helper(): void {",
					"\t\t\tload_result();",
					"\t\t\tDate.now();",
					"\t\t\tcache.set('first', 1);",
					"\t\t}",
					"\t\texpect(true).toBe(true);",
					"\t});",
					"\ttest('second', async () => {",
					"\t\tfunction another_unused_helper(): void {",
					"\t\t\tload_result();",
					"\t\t\tDate.now();",
					"\t\t\tcache.set('second', 2);",
					"\t\t}",
					"\t\texpect(true).toBe(true);",
					"\t});",
					"});",
				].join("\n"),
				"tests/shadowed-effects.test.ts": [
					"async function load_result(): Promise<number> { return 1; }",
					"const cache = new Map<string, number>();",
					"describe('shadowed effects', () => {",
					"\ttest('local values', async () => {",
					"\t\tconst load_result = (): number => 1;",
					"\t\tconst cache = new Map<string, number>();",
					"\t\tload_result();",
					"\t\tcache.set('local', 1);",
					"\t\texpect(load_result()).toBe(1);",
					"\t});",
					"\ttest('another local value', async () => {",
					"\t\tconst cache = new Map<string, number>();",
					"\t\tcache.set('other', 2);",
					"\t\texpect(cache.get('other')).toBe(2);",
					"\t});",
					"});",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect({
			async_completion: violations.filter((item) => item.rule_id() === "unasserted-async-completion").length,
			time_dependency: violations.filter((item) => item.rule_id() === "test-time-dependency").length,
			order_dependency: violations.filter((item) => item.rule_id() === "test-order-dependency").length,
		}).toEqual({ async_completion: 0, time_dependency: 0, order_dependency: 0 });
	});

	test("reports discarded or conditionally awaited async results", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"tests/discarded-async-results.test.ts": [
					"async function persist_record(): Promise<string> { return 'saved'; }",
					"describe('async completion', () => {",
					"\ttest('discards a pending result', () => {",
					"\t\tconst pending = persist_record();",
					"\t\tvoid pending;",
					"\t\texpect(true).toBe(true);",
					"\t});",
					"\ttest('conditionally awaits the result', async () => {",
					"\t\tconst pending = persist_record();",
					"\t\tif (Math.random() > 0) {",
					"\t\t\tawait pending;",
					"\t\t}",
					"\t\texpect(true).toBe(true);",
					"\t});",
					"\ttest('returns the result to Jest', () => {",
					"\t\tconst pending = persist_record();",
					"\t\texpect(true).toBe(true);",
					"\t\treturn pending;",
					"\t});",
					"\ttest('awaits the result', async () => {",
					"\t\tconst pending = persist_record();",
					"\t\tawait pending;",
					"\t\texpect(true).toBe(true);",
					"\t});",
					"});",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "unasserted-async-completion")).toHaveLength(2);
	});

	test("reports order-dependent mutation through a module object property", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"tests/shared-property-state.test.ts": [
					"const shared_state = { labels: [] as string[] };",
					"describe('shared labels', () => {",
					"\ttest('records the first label', () => {",
					"\t\tshared_state.labels.push('first');",
					"\t\texpect(shared_state.labels).toHaveLength(1);",
					"\t});",
					"\ttest('records the second label', () => {",
					"\t\tshared_state.labels.push('second');",
					"\t\texpect(shared_state.labels).toHaveLength(1);",
					"\t});",
					"});",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "test-order-dependency")).toHaveLength(1);
	});
});
