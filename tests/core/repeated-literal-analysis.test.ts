import { describe, expect, test } from "@jest/globals";
import { SourceReferenceIndex } from "src/core/source_reference_index";
import { LintStageTimer } from "src/lint_stage_timer";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import { LiteralConstantReferenceIndex } from "src/rules/literal_constant_reference_index";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TestFixture } from "tests/core/test-fixture";

describe("project-wide repeated literal analysis", () => {
	test("does not treat Python __all__ export names as repeated string literals", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const execution = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"tools/webmcp_project/__init__.py": [
					"__all__ = [",
					'    "BrowserBridge",',
					'    "ProjectBrowserBridge",',
					'    "ProjectConfig",',
					'    "ProjectSettings",',
					'    "Repository",',
					'    "UpstreamGatewayDependencies",',
					'    "UserscriptsPlugin",',
					"]",
				].join("\n"),
				"tools/webmcp_project/browser_bridge/__init__.py": [
					"__all__ = [",
					'    "BrowserBridge",',
					'    "BrowserBridgeCallStore",',
					'    "BrowserBridgeTransport",',
					'    "ProjectBrowserBridge",',
					'    "UpstreamGatewayDependencies",',
					'    "WebMcpProjectTasks",',
					"]",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) => production_lint_configuration.lint_report(options, mode),
		);
		const violations = execution.report.violations;
		const literal_diagnostics = violations.filter(
			(item) => item.rule_id() === "repeated-literal" || item.rule_id() === "literal-constant-reuse",
		);
		const literal_index = new LiteralConstantReferenceIndex(
			execution.context.files().filter((source) => source.file_name.product()),
			new DiagnosticRule("literal-constant-reuse"),
			new DiagnosticRule("repeated-literal"),
			new LintStageTimer(),
			new SourceReferenceIndex<string>(),
		);
		literal_index.register_constants();
		literal_index.register_references();

		expect(literal_diagnostics).toEqual([]);
		expect(literal_index.collect_violations()).toEqual([]);
	});

	test("excludes test literals from repeated-literal and constant-reuse diagnostics", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const execution = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"messages.ts": 'export const SHARED_MESSAGE = "production response unavailable";',
				"messages.py": 'SHARED_MESSAGE = "production response unavailable"',
				"consumer.ts": [
					"export class MessageConsumer {",
					'\tpublic message(): string { return "production response unavailable"; }',
					"}",
				].join("\n"),
				"consumer.py": [
					"class MessageConsumer:",
					'    def message(self) -> str: return "production response unavailable"',
				].join("\n"),
				"tests/messages.test.ts": [
					"describe('messages', () => {",
					"\ttest('uses fixtures', () => {",
					'\t\tconst first = "production response unavailable";',
					'\t\tconst second = "production response unavailable";',
					"\t\texpect(first).toBe(second);",
					"\t});",
					"});",
				].join("\n"),
				"tests/test_messages.py": [
					"import unittest",
					"class TestMessages(unittest.TestCase):",
					"    def test_uses_fixtures(self) -> None:",
					'        first = "production response unavailable"',
					'        second = "production response unavailable"',
					"        self.assertEqual(first, second)",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) => production_lint_configuration.lint_report(options, mode),
		);
		const violations = execution.report.violations;
		const literal_diagnostics = violations.filter(
			(item) => item.rule_id() === "repeated-literal" || item.rule_id() === "literal-constant-reuse",
		);
		const literal_index = new LiteralConstantReferenceIndex(
			execution.context.files().filter((source) => source.file_name.product()),
			new DiagnosticRule("literal-constant-reuse"),
			new DiagnosticRule("repeated-literal"),
			new LintStageTimer(),
			new SourceReferenceIndex<string>(),
		);
		literal_index.register_constants();
		literal_index.register_references();
		const test_file_diagnostics = literal_diagnostics.filter((item) => item.file().startsWith("tests/"));
		const production_reuse_files = literal_diagnostics
			.filter((item) => item.rule_id() === "literal-constant-reuse")
			.map((item) => item.file())
			.sort();

		expect({ test_file_diagnostics, production_reuse_files }).toEqual({
			test_file_diagnostics: [],
			production_reuse_files: ["consumer.py", "consumer.ts"],
		});
		const indexed_violations = literal_index.collect_violations().map((item) => ({
			file: item.file(),
			line: item.line(),
			rule_id: item.rule_id(),
		}));
		const reported_violations = literal_diagnostics.map((item) => ({
			file: item.file(),
			line: item.line(),
			rule_id: item.rule_id(),
		}));
		expect(
			indexed_violations.sort(
				(left, right) =>
					left.file.localeCompare(right.file) || left.line - right.line || left.rule_id.localeCompare(right.rule_id),
			),
		).toEqual(
			reported_violations.sort(
				(left, right) =>
					left.file.localeCompare(right.file) || left.line - right.line || left.rule_id.localeCompare(right.rule_id),
			),
		);
	});

	test("reports every repeated occurrence and reuses matching constants", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const execution = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"occurrences.ts": [
					"function report(): void {",
					'  write({ payload: ["remote connection is not available"] });',
					'  log({ payload: { message: "remote connection is not available" } });',
					'  throw new Error(["remote connection is not available"][0]);',
					"}",
				].join("\n"),
				"occurrences.py": [
					"def report() -> None:",
					'    write({"payload": ["remote connection is not available"]})',
					'    log({"payload": {"message": "remote connection is not available"}})',
					'    raise RuntimeError(["remote connection is not available"][0])',
				].join("\n"),
				"constants.ts": 'export const CONNECTION_MESSAGE = "connection is unavailable";',
				"messages.ts": ["function report(): void {", '  write("connection is unavailable");', "}"].join("\n"),
				"constants.py": 'CONNECTION_MESSAGE = "connection is unavailable"',
				"messages.py": ["def report() -> None:", '    write("connection is unavailable")'].join("\n"),
				"requested.ts": [
					"function report(): void {",
					'  write("service response is unavailable");',
					'  log("service response is unavailable");',
					"}",
				].join("\n"),
				"requested.py": [
					"def report() -> None:",
					'    write("service response is unavailable")',
					'    log("service response is unavailable")',
				].join("\n"),
				"documented.ts": [
					"function report(): void {",
					'  "project data is not available";',
					"  if (true) {",
					'    "project data is not available";',
					"  }",
					'  write("project data is not available");',
					'  log("project data is not available");',
					'  throw new Error("project data is not available");',
					"}",
				].join("\n"),
				"documented.py": [
					"def report() -> None:",
					'    """project data is not available"""',
					"    if True:",
					'        "project data is not available"',
					'    write("project data is not available")',
					'    log("project data is not available")',
					'    raise RuntimeError("project data is not available")',
				].join("\n"),
			},
			(production_lint_configuration, options, mode) => production_lint_configuration.lint_report(options, mode),
		);
		const violations = execution.report.violations;
		const literal_index = new LiteralConstantReferenceIndex(
			execution.context.files().filter((source) => source.file_name.product()),
			new DiagnosticRule("literal-constant-reuse"),
			new DiagnosticRule("repeated-literal"),
			new LintStageTimer(),
			new SourceReferenceIndex<string>(),
		);
		literal_index.register_constants();
		literal_index.register_references();
		/** Responsibilities: _literal occurrence counts_. **/
		const repeated_in = (file: string): number =>
			violations.filter((item) => item.rule_id() === "repeated-literal" && item.file() === file).length;
		const constant_uses = violations.filter((item) => item.rule_id() === "literal-constant-reuse");
		expect({
			occurrences_ts: repeated_in("occurrences.ts"),
			occurrences_py: repeated_in("occurrences.py"),
			requested_ts: repeated_in("requested.ts"),
			requested_py: repeated_in("requested.py"),
			documented_ts: repeated_in("documented.ts"),
			documented_py: repeated_in("documented.py"),
			constant_targets: constant_uses.map((item) => item.file()).sort(),
		}).toEqual({
			occurrences_ts: 3,
			occurrences_py: 3,
			requested_ts: 2,
			requested_py: 2,
			documented_ts: 5,
			documented_py: 3,
			constant_targets: ["messages.py", "messages.ts"],
		});
		const indexed_violations = literal_index.collect_violations().map((item) => ({
			file: item.file(),
			line: item.line(),
			rule_id: item.rule_id(),
		}));
		const reported_violations = violations
			.filter((item) => item.rule_id() === "repeated-literal" || item.rule_id() === "literal-constant-reuse")
			.map((item) => ({ file: item.file(), line: item.line(), rule_id: item.rule_id() }));
		expect(
			indexed_violations.sort(
				(left, right) =>
					left.file.localeCompare(right.file) || left.line - right.line || left.rule_id.localeCompare(right.rule_id),
			),
		).toEqual(
			reported_violations.sort(
				(left, right) =>
					left.file.localeCompare(right.file) || left.line - right.line || left.rule_id.localeCompare(right.rule_id),
			),
		);
	});

	test("selects the same matching constant regardless of source order", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const execution = fixture.collect_fixture_execution({
			"a-message.ts": 'export const ZULU_MESSAGE = "a shared response";',
			"z-message.ts": 'export const ALPHA_MESSAGE = "a shared response";',
			"consumer.ts": 'export function message(): string { return "a shared response"; }',
		});
		const sources = execution.context.files();
		const ordered_index = new LiteralConstantReferenceIndex(
			sources,
			new DiagnosticRule("literal-constant-reuse"),
			new DiagnosticRule("repeated-literal"),
			new LintStageTimer(),
			new SourceReferenceIndex<string>(),
		);
		ordered_index.register_constants();
		ordered_index.register_references();
		const ordered_messages = ordered_index.collect_violations().map((violation) => violation.message());
		const reversed_sources = [...sources];
		reversed_sources.reverse();
		const reversed_index = new LiteralConstantReferenceIndex(
			reversed_sources,
			new DiagnosticRule("literal-constant-reuse"),
			new DiagnosticRule("repeated-literal"),
			new LintStageTimer(),
			new SourceReferenceIndex<string>(),
		);
		reversed_index.register_constants();
		reversed_index.register_references();
		const reversed_messages = reversed_index.collect_violations().map((violation) => violation.message());

		expect({ ordered_messages, reversed_messages }).toEqual({
			ordered_messages: ['non-trivial string literal must use existing constant "ALPHA_MESSAGE"'],
			reversed_messages: ['non-trivial string literal must use existing constant "ALPHA_MESSAGE"'],
		});
	});

	test("does not suggest an object constant for one of its nested string values", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const execution = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"rule-data.ts": [
					"export const QUALITY_RULE_DATA = {",
					'\tmessage: "parse-error",',
					"} as const;",
					"export function is_parse_error(rule_id: string): boolean {",
					'\treturn rule_id !== "parse-error";',
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) => production_lint_configuration.lint_report(options, mode),
		);
		const violations = execution.report.violations;
		const literal_diagnostics = violations.filter(
			(item) => item.rule_id() === "literal-constant-reuse" || item.rule_id() === "repeated-literal",
		);
		const literal_index = new LiteralConstantReferenceIndex(
			execution.context.files().filter((source) => source.file_name.product()),
			new DiagnosticRule("literal-constant-reuse"),
			new DiagnosticRule("repeated-literal"),
			new LintStageTimer(),
			new SourceReferenceIndex<string>(),
		);
		literal_index.register_constants();
		literal_index.register_references();

		expect(literal_diagnostics).toEqual([]);
		expect(literal_index.collect_violations()).toEqual([]);
	});

	test("keeps nested production repetition while excluding test values from reuse", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const execution = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"local-constant.ts": [
					"export function first(): string {",
					'  const PRIVATE_MESSAGE = "private local response is missing";',
					"  return PRIVATE_MESSAGE;",
					"}",
					"export function second(): string {",
					'  return "private local response is missing";',
					"}",
				].join("\n"),
				"limited.ts": [
					"function report(): void {",
					'  write("short");',
					'  log("short");',
					'  throw new Error("short");',
					"}",
					"function nested(): void {",
					"  function child(): void {",
					'    write("nested message");',
					'    log("nested message");',
					"  }",
					"}",
				].join("\n"),
				"enum-values.ts": 'enum DeclarationKind { Function = "function", Contract = "contract" }',
				"tests/messages.test.ts": [
					"describe('messages', () => {",
					"  test('repeats', () => {",
					'    write("test message");',
					'    log("test message");',
					'    throw new Error("test message");',
					"    expect(true).toBe(true);",
					"  });",
					"});",
				].join("\n"),
				"tests/test_messages.py": [
					"import unittest",
					"class TestMessages(unittest.TestCase):",
					"    def test_repeats(self) -> None:",
					'        write("test message")',
					'        log("test message")',
					'        raise RuntimeError("test message")',
					"        self.assertTrue(True)",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) => production_lint_configuration.lint_report(options, mode),
		);
		const violations = execution.report.violations;
		const repeated_locations = violations
			.filter((item) => item.rule_id() === "repeated-literal")
			.map((item) => [item.file(), item.line()]);
		const constant_reuse_count = violations.filter((item) => item.rule_id() === "literal-constant-reuse").length;
		const enum_file_violations = violations.filter((item) => item.file() === "enum-values.ts");
		const enum_value_count = enum_file_violations.filter((item) => item.rule_id().includes("literal")).length;
		const expected_repeated_locations = [
			["limited.ts", 8],
			["limited.ts", 9],
			["local-constant.ts", 2],
			["local-constant.ts", 6],
		];
		expect({ repeated_locations, constant_reuse_count, enum_value_count }).toEqual({
			repeated_locations: expected_repeated_locations,
			constant_reuse_count: 0,
			enum_value_count: 0,
		});
	});
});
