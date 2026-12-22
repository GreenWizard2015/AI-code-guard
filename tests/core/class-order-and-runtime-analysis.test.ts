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
import { FORBIDDEN_SYNTAX_PROBE_FILES } from "tests/core/constants/ast_analysis/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("class ordering and runtime analysis", () => {
	test("enforces implementation-before-public ordering in both languages", () => {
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
				"public-before-private.ts": ["class Sample {", "  publicApi() {}", "  private helper() {}", "}"].join("\n"),
				"private-before-public.ts": ["class Sample {", "  private helper() {}", "  publicApi() {}", "}"].join("\n"),
				"ordered-constructor.ts": [
					"class Sample {",
					"  private helper() {}",
					"  public constructor() {}",
					"  publicApi() {}",
					"}",
				].join("\n"),
				"python-public-before-private.py": [
					"class Sample:",
					"    def public_api(self):",
					"        return 1",
					"    def _helper(self):",
					"        return 2",
				].join("\n"),
				"python-private-before-public.py": [
					"class Sample:",
					"    def _helper(self):",
					"        return 2",
					"    def public_api(self):",
					"        return 1",
				].join("\n"),
				"constructor-order.ts": [
					"class Sample {",
					"  publicApi() {}",
					"  constructor() {}",
					"  private helper() {}",
					"}",
				].join("\n"),
				"constructor-order.py": [
					"class Sample:",
					"    def public_api(self):",
					"        return 1",
					"    def __init__(self):",
					"        self.value = 1",
					"    def _helper(self):",
					"        return 2",
				].join("\n"),
				"multiple-order-issues.ts": [
					"class Sample {",
					"  public first() {}",
					"  public second() {}",
					"  constructor() {}",
					"  private helper() {}",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const order_violations = violations.filter((item) => item.rule_id() === "method-order");
		const multiple_class_violations = order_violations.filter((item) =>
			item.file().endsWith("multiple-order-issues.ts"),
		);
		const typescript_constructor_violations = order_violations.filter((item) =>
			item.file().endsWith("constructor-order.ts"),
		);
		const python_constructor_violations = order_violations.filter((item) =>
			item.file().endsWith("constructor-order.py"),
		);
		expect({
			method_order: order_violations.length,
			multiple_class: multiple_class_violations.length,
			typescript_constructor_class: typescript_constructor_violations.length,
			python_constructor_class: python_constructor_violations.length,
			legacy_public: violations.some((item) => item.rule_id() === "method-order-public"),
			legacy_constructor_before: violations.some((item) => item.rule_id() === "method-order-constructor-before"),
			legacy_constructor_after: violations.some((item) => item.rule_id() === "method-order-constructor-after"),
		}).toEqual({
			method_order: 5,
			multiple_class: 1,
			typescript_constructor_class: 1,
			python_constructor_class: 1,
			legacy_public: false,
			legacy_constructor_before: false,
			legacy_constructor_after: false,
		});
	});

	test("detects forbidden syntax rules", () => {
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
			FORBIDDEN_SYNTAX_PROBE_FILES,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const messages = violations.map((item) => item.message());
		const expected_messages = [
			"avoid broad try/catch or try/except blocks",
			"catch one exception type per except handler",
			"avoid static methods",
			"avoid class methods",
			"avoid prototype-based class construction",
			"avoid .bind calls",
			"avoid dynamic class construction with type(...)",
			"avoid repeated isinstance checks in business logic",
			"avoid getattr for normal control flow",
			"avoid setattr for normal control flow",
			"avoid callable feature detection for project-owned interfaces",
			"avoid inferring tool results from multiple shapes",
			"avoid Object.prototype.toString.call",
			"avoid direct access through temporary results or spread copies",
			"function has too many arguments (found 6)",
		];
		expect(expected_messages.filter((message) => !messages.includes(message))).toEqual([]);
	});

	test("detects prototype mutation, temporary indexing, and constructor-only initialization rules", () => {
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
				"prototype-string.ts": ["class Constructor {}", "Constructor['prototype'].run = function run() {};"].join("\n"),
				"prototype-updates.ts": [
					"class Constructor { public value = 0; public read(): number { return this.value; } }",
					"Constructor.prototype.value += 1;",
					"Constructor.prototype.value++;",
					"Object['setPrototypeOf']({}, Constructor.prototype);",
				].join("\n"),
				"temporary.ts": [
					'void [...["rule"]].sort();',
					'void ({ ...{ mode: "fast" } }).mode;',
					'const rule_ids = ["rule"]; rule_ids.sort();',
					'const rule_options = { mode: "fast" }; rule_options.mode;',
					'const files = ["first", "second"];',
					"const sorted_files = [...files];",
					"sorted_files.sort();",
					"sorted_files.join(',');",
					"new Date().toISOString();",
					"new Date().toString;",
					'new Date()["toISOString"]();',
					'const METHOD = "toISOString";',
					"new Date()[METHOD]();",
					'factory()["value"];',
					"factory()[key];",
					"factory()[key]();",
					"factory().items[key];",
					"factory()[key].value;",
					"factory().value; factory().run();",
					"const value = factory(); value.value; value[key];",
				].join("\n"),
				"temporary.py": [
					'[*["rule"]].sort()',
					'{**{"mode": "fast"}}["mode"]',
					'rule_ids = [*["rule"]]\nrule_ids.sort()',
					'options = {**{"mode": "fast"}}\noptions["mode"]',
					'factory()["value"]',
					"factory()[key]",
					"factory()[key]()",
					"factory().items[key]",
					"factory()[key].value",
					"factory().value; factory().run()",
					"Reader().read(); Reader().value",
					"value = factory()",
					"value.value",
					"value[key]",
				].join("\n"),
				"temporary-instance-parameter.ts": [
					"class Counter { public increment(value: number): number { return value; } }",
					'function run(method: "increment"): number { return new Counter()[method](1); }',
				].join("\n"),
				"bind-apply.ts": [
					"class Counter { public increment(value: number): number { return value; } }",
					"const counter = new Counter();",
					"const bind = counter.increment.bind;",
					"const callback = bind.apply(counter.increment, [counter]);",
					"callback(1);",
				].join("\n"),
				"constructor-work.ts": [
					"class Direct {",
					"  private readonly name: string;",
					"  constructor(name: string) { this.name = this.normalize(name); }",
					"  private normalize(name: string): string { return name.trim(); }",
					"}",
					"class Computed {",
					"  private readonly name: string;",
					'  constructor(name: string) { this["name"] = this.normalize(name) + "!"; }',
					"  private normalize(name: string): string { return name.trim(); }",
					"}",
				].join("\n"),
				"field-cache.ts": [
					"class CacheOwner {",
					"  private readonly values = new Map<string, string>();",
					"  private readonly aliases = new WeakMap<object, string>();",
					"  private readonly helper = new CacheHelper();",
					'  private readonly typescript_extensions = [".ts", ".tsx"];',
					'  private readonly disk_cache_enabled = process.env[NODE_ENV_VARIABLE] !== "test";',
					"  private readonly enabled = false;",
					'  private readonly language = "python" as const;',
					"  private readonly retry_count = -1;",
					'  private static readonly extension = ".ts";',
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const temporary_file_violations = violations.filter((item) => item.file() === "temporary.ts");
		const temporary_result_access_violations = temporary_file_violations.filter(
			(item) => item.rule_id() === "temporary-result-access",
		);
		const assigned_copy_violations = temporary_result_access_violations.filter((item) => {
			const is_at_or_after_copy_start = item.line() >= 3;
			const is_at_or_before_copy_end = item.line() <= 6;
			return is_at_or_after_copy_start && is_at_or_before_copy_end;
		});
		/** Responsibilities: _diagnostic location counts_. **/
		const location_counts = (locations: readonly string[]): object => {
			const counts = new Map<string, number>();
			for (const location of locations) {
				counts.set(location, (counts.get(location) ?? 0) + 1);
			}
			return Object.fromEntries(counts);
		};
		expect({
			prototype_assignment_locations: location_counts(
				violations
					.filter((item) => item.rule_id() === "typescript-prototype-assignment")
					.map((item) => `${item.file()}:${item.line()}`)
					.sort(),
			),
			temporary_result_access_locations: location_counts(
				violations
					.filter((item) => item.rule_id() === "temporary-result-access")
					.map((item) => `${item.file()}:${item.line()}`)
					.sort(),
			),
			bind_call_locations: violations
				.filter((item) => item.rule_id() === "typescript-bind")
				.map((item) => `${item.file()}:${item.line()}`),
			complex_constructor_locations: violations
				.filter((item) => item.rule_id() === "complex-constructor")
				.map((item) => `${item.file()}:${item.line()}`)
				.sort(),
			assigned_copy_reported: assigned_copy_violations.length > 0,
			field_initializers: location_counts(
				violations
					.filter((item) => item.rule_id() === "field-in-constructor")
					.map((item) => `${item.file()}:${item.line()}`)
					.sort(),
			),
		}).toEqual({
			prototype_assignment_locations: {
				"prototype-string.ts:2": 1,
				"prototype-updates.ts:2": 1,
				"prototype-updates.ts:3": 1,
				"prototype-updates.ts:4": 1,
			},
			temporary_result_access_locations: {
				"temporary-instance-parameter.ts:2": 1,
				"temporary.py:1": 1,
				"temporary.py:10": 1,
				"temporary.py:11": 1,
				"temporary.py:13": 2,
				"temporary.py:2": 1,
				"temporary.py:7": 1,
				"temporary.py:8": 1,
				"temporary.py:9": 1,
				"temporary.ts:1": 1,
				"temporary.ts:10": 1,
				"temporary.ts:11": 1,
				"temporary.ts:13": 1,
				"temporary.ts:14": 1,
				"temporary.ts:15": 1,
				"temporary.ts:16": 1,
				"temporary.ts:17": 1,
				"temporary.ts:18": 1,
				"temporary.ts:2": 1,
				"temporary.ts:9": 1,
			},
			bind_call_locations: ["bind-apply.ts:4"],
			complex_constructor_locations: ["constructor-work.ts:3", "constructor-work.ts:8"],
			assigned_copy_reported: false,
			field_initializers: {
				"field-cache.ts:2": 1,
				"field-cache.ts:3": 1,
				"field-cache.ts:4": 1,
				"field-cache.ts:5": 1,
				"field-cache.ts:6": 1,
			},
		});
	});
});
