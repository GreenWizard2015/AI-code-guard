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
import type { ParenthesizedInitializerLocations } from "tests/core/types";

describe("coding-lint type boundary edge cases", () => {
	test("rejects optional parameters at protocol, implementation, and function boundaries", () => {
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
				"protocol.ts": [
					"interface PollingCancellation {",
					'  addEventListener(type: "abort", listener: EventListener, options?: AddEventListenerOptions): void;',
					"}",
					"class NoPollingCancellation implements PollingCancellation {",
					'  addEventListener(_type: "abort", _listener: EventListener, _options?: AddEventListenerOptions): void {}',
					"}",
				].join("\n"),
				"diagnostic-rule.ts": [
					"interface RuleContract {",
					"  violation(file: string, line: number, parameters?: RuleParameters): ViolationContract;",
					"}",
					"class DiagnosticRule implements RuleContract {",
					"  public violation(file: string, line: number, parameters?: RuleParameters): ViolationContract {",
					"    return {} as ViolationContract;",
					"  }",
					"}",
				].join("\n"),
				"domain.ts": "function load(options?: AddEventListenerOptions): void {}",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const optional_parameters = violations.filter((item) => item.rule_id() === "nullable-domain-type");

		expect({
			protocol: optional_parameters
				.filter((item) => item.file() === "protocol.ts")
				.map((item) => `${item.file()}:${item.line()}`),
			diagnostic_rule: optional_parameters
				.filter((item) => item.file() === "diagnostic-rule.ts")
				.map((item) => `${item.file()}:${item.line()}`),
			function_boundary: optional_parameters
				.filter((item) => item.file() === "domain.ts")
				.map((item) => `${item.file()}:${item.line()}`),
		}).toEqual({
			protocol: ["protocol.ts:2", "protocol.ts:5"],
			diagnostic_rule: ["diagnostic-rule.ts:2", "diagnostic-rule.ts:5"],
			function_boundary: ["domain.ts:1"],
		});
	});

	test("detects rest unions at callable boundaries", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"rest-union.ts": [
					"type Context = { value: string };",
					"function collect(...provided: readonly (Context | readonly string[] | undefined)[]): void {}",
					"function collect_arrays(...provided: (Context[] | string[])[]): void {}",
					'type ParseMode = "json" | "text";',
					"function collect_named_union(...modes: ParseMode): void {}",
					"function collect_named(...values: readonly string[]): void {}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const rest_unions = violations.filter((item) => item.rule_id() === "typescript-rest-union-contract");
		const rest_union_locations = Object.fromEntries(rest_unions.map((item) => [`${item.file()}:${item.line()}`, true]));

		expect(rest_union_locations).toEqual({
			"rest-union.ts:2": true,
			"rest-union.ts:3": true,
			"rest-union.ts:5": true,
		});
	});

	test("rejects explicit type assertions while allowing const inference", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"assertions.ts": [
					"const first = value as string;",
					"const second = <string>value;",
					"const literal = value as const;",
				].join("\n"),
				"non-null-assertion.ts": [
					"function read(values: ReadonlyMap<string, string>): string {",
					'  return values.get("key")!;',
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const type_assertions = violations.filter((item) => item.rule_id() === "typescript-type-assertion");
		const type_assertion_locations = Object.fromEntries(
			type_assertions.map((item) => [`${item.file()}:${item.line()}`, true]),
		);

		expect(type_assertion_locations).toEqual({
			"assertions.ts:1": true,
			"assertions.ts:2": true,
			"non-null-assertion.ts:2": true,
		});
	});

	test("detects zero-index guards through direct and parenthesized expressions", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"array-guard.ts": [
					"function read(...parameter_values: readonly string[]): string {",
					"  const parameters = parameter_values[0];",
					"  if (parameters !== undefined) { return parameters; }",
					'  return "";',
					"}",
					"function read_missing(...parameter_values: readonly string[]): string {",
					"  const parameter = parameter_values[0];",
					'  if (parameter === undefined) { return ""; }',
					"  return parameter;",
					"}",
				].join("\n"),
				"array-guard-parenthesized.ts": [
					"function read(...parameter_values: readonly string[]): string {",
					"  const parameters = parameter_values[0];",
					"  if ((parameters !== undefined)) { return parameters; }",
					'  return "";',
					"}",
				].join("\n"),
				"array-initializer-parenthesized.ts": [
					"function read(...parameter_values: readonly string[]): string {",
					"  const parameters = (parameter_values[0]);",
					"  if (parameters !== undefined) { return parameters; }",
					'  return "";',
					"}",
					"function read_arithmetic_zero(...parameter_values: readonly string[]): string {",
					"  const parameters = parameter_values[1 - 1];",
					"  if (parameters !== undefined) { return parameters; }",
					'  return "";',
					"}",
					"function read_satisfies_assertion(...parameter_values: readonly string[]): string {",
					"  const parameters = parameter_values[0] satisfies string;",
					"  if (parameters !== undefined) { return parameters; }",
					'  return "";',
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const zero_index_issues = violations.filter((item) => item.rule_id() === "single-item-array-state");
		const parenthesized_initializer_locations = zero_index_issues
			.filter((item) => item.file() === "array-initializer-parenthesized.ts")
			.map((item) => `${item.file()}:${item.line()}`);
		const parenthesized_initializer_findings: ParenthesizedInitializerLocations = {
			finding_1: parenthesized_initializer_locations[0] ?? "missing finding 1",
			finding_2: parenthesized_initializer_locations[1] ?? "missing finding 2",
			finding_3: parenthesized_initializer_locations[2] ?? "missing finding 3",
		};

		expect({
			direct_guards: zero_index_issues
				.filter((item) => item.file() === "array-guard.ts")
				.map((item) => `${item.file()}:${item.line()}`),
			parenthesized_guard: zero_index_issues
				.filter((item) => item.file() === "array-guard-parenthesized.ts")
				.map((item) => `${item.file()}:${item.line()}`),
			parenthesized_initializer: parenthesized_initializer_findings,
		}).toEqual({
			direct_guards: ["array-guard.ts:3", "array-guard.ts:8"],
			parenthesized_guard: ["array-guard-parenthesized.ts:3"],
			parenthesized_initializer: {
				finding_1: "array-initializer-parenthesized.ts:3",
				finding_2: "array-initializer-parenthesized.ts:8",
				finding_3: "array-initializer-parenthesized.ts:13",
			},
		});
	});

	test("detects normalized zero indexes and asserted values", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"array-index-parenthesized.ts": [
					"function read(...parameter_values: readonly string[]): string {",
					"  const parameters = parameter_values[(0)];",
					"  if (parameters !== undefined) { return parameters; }",
					'  return "";',
					"}",
					"function read_plus_zero(...parameter_values: readonly string[]): string {",
					"  const parameters = parameter_values[+0];",
					"  if (parameters !== undefined) { return parameters; }",
					'  return "";',
					"}",
				].join("\n"),
				"array-index-nonnull.ts": [
					"function read(...parameter_values: readonly string[]): string {",
					"  const parameters = parameter_values[0]!;",
					"  if (parameters !== undefined) { return parameters; }",
					'  return "";',
					"}",
					"function read_as_assertion(...parameter_values: readonly string[]): string {",
					"  const parameters = parameter_values[0] as string;",
					"  if (parameters !== undefined) { return parameters; }",
					'  return "";',
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const zero_index_issues = violations.filter((item) => item.rule_id() === "single-item-array-state");

		expect({
			parenthesized_index: zero_index_issues
				.filter((item) => item.file() === "array-index-parenthesized.ts")
				.map((item) => `${item.file()}:${item.line()}`),
			asserted_values: zero_index_issues
				.filter((item) => item.file() === "array-index-nonnull.ts")
				.map((item) => `${item.file()}:${item.line()}`),
		}).toEqual({
			parenthesized_index: ["array-index-parenthesized.ts:3", "array-index-parenthesized.ts:8"],
			asserted_values: ["array-index-nonnull.ts:3", "array-index-nonnull.ts:8"],
		});
	});
});
