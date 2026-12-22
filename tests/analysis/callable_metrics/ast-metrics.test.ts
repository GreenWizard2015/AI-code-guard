import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import "src/core/project-context/lint_project_context_creator";
import { CallableMetrics } from "src/analysis/callable_metrics/callable_metrics";
import { ASTVerifierRegistry } from "src/ast_verifier_registry";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { LintStageTimer } from "src/lint_stage_timer";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import type { ViolationContract } from "src/reporting_protocols";
import { TypeScriptArrayStateRules } from "src/rules/typescript/syntax-rules/types/array_state/type_script_array_state_rules";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import {
	ARGUMENT_FUNCTION_NODE,
	SHORT_FUNCTION_NODE,
	SHORT_METHOD_CLASS,
} from "tests/core/constants/ast_nodes/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { TestFixture } from "tests/core/test-fixture";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";
import { ASTVerifierTestContext } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_context";
import ts from "typescript";

describe("AST metric rules", () => {
	test("applies function metrics from normalized nodes", () => {
		const violations: ViolationContract[] = [];
		const metrics = new CallableMetrics(violations, "helper.py", ARGUMENT_FUNCTION_NODE, false, new LintStageTimer());
		metrics.append_callable_metrics();

		const messages = violations.map((item) => item.message());
		const all_violations_on_expected_line = violations.every((item) => item.line() === 5);
		expect({ messages, all_violations_on_expected_line }).toEqual({
			messages: expect.arrayContaining([
				expect.stringContaining("function is too short"),
				expect.stringContaining("function has too many arguments (found 6)"),
			]),
			all_violations_on_expected_line: true,
		});
	});

	test("allows functions and methods up to 100 characters despite line minimum", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const functionViolations: ViolationContract[] = [];
		const metrics = new CallableMetrics(
			functionViolations,
			"short.ts",
			SHORT_FUNCTION_NODE,
			false,
			new LintStageTimer(),
		);
		metrics.append_callable_metrics();
		const methodViolations: ViolationContract[] = [];
		test_fixture._ast_nodes.append_class_violations(methodViolations, "Service.ts", SHORT_METHOD_CLASS);

		const method_has_size_violation = methodViolations.some((item) => item.message().includes("method has"));
		expect({ functionViolations, method_has_size_violation }).toEqual({
			functionViolations: [],
			method_has_size_violation: false,
		});
	});

	test("keeps the minimum-line violation above the 100-character boundary", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations: ViolationContract[] = [];
		const metrics = new CallableMetrics(
			violations,
			"long-enough.ts",
			test_fixture._ast_nodes.callable_node({
				name: "longEnoughFunction",
				start: 4,
				end: 5,
				argument_count: 0,
				characters: 101,
				exception_only: false,
				lines: 2,
				sloc: 2,
				control_flow_depth: 0,
				visibility: "public",
			}),
			false,
			new LintStageTimer(),
		);
		metrics.append_callable_metrics();

		expect(violations.map((item) => item.message())).toContain("function is too short");
	});

	test("does not allow the character exception for private methods", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations: ViolationContract[] = [];
		const metrics = new CallableMetrics(
			violations,
			"private.ts",
			test_fixture._ast_nodes.callable_node({
				name: "helper",
				start: 4,
				end: 5,
				argument_count: 0,
				lines: 2,
				sloc: 2,
				characters: 100,
				control_flow_depth: 0,
				exception_only: false,
				visibility: "private",
			}),
			true,
			new LintStageTimer(),
		);
		metrics.append_callable_metrics();

		expect(violations.map((item) => item.message())).toContain("method is too short");
	});

	test("ignores a multiline signature when counting body lines", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations: ViolationContract[] = [];
		const metrics = new CallableMetrics(
			violations,
			"inline-state.ts",
			test_fixture._ast_nodes.callable_node({
				name: "run_edit_flow",
				start: 4,
				end: 20,
				lines: 17,
				sloc: 2,
				argument_count: 2,
				characters: 100,
				control_flow_depth: 0,
				exception_only: false,
				visibility: "public",
			}),
			false,
			new LintStageTimer(),
		);
		metrics.append_callable_metrics();

		expect(violations).toEqual([]);
	});

	test("uses the combined body-size metric for the maximum size", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations: ViolationContract[] = [];
		const metrics = new CallableMetrics(
			violations,
			"large.ts",
			test_fixture._ast_nodes.callable_node({
				name: "largeFunction",
				start: 0,
				end: 30,
				lines: 31,
				sloc: 2,
				argument_count: 0,
				characters: 101,
				control_flow_depth: 0,
				exception_only: false,
				visibility: "public",
			}),
			false,
			new LintStageTimer(),
		);
		metrics.append_callable_metrics();

		expect(violations.map((item) => item.message())).toEqual(["function is too long"]);
	});

	test("reports callable control-flow nesting above the shared limit", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations: ViolationContract[] = [];
		const metrics = new CallableMetrics(
			violations,
			"nested.ts",
			test_fixture._ast_nodes.callable_node({
				name: "nested",
				start: 6,
				end: 20,
				lines: 14,
				sloc: 14,
				argument_count: 0,
				characters: 101,
				control_flow_depth: 4,
				exception_only: false,
				visibility: "public",
			}),
			false,
			new LintStageTimer(),
		);
		metrics.append_callable_metrics();

		expect(violations.map((item) => item.rule_id())).toContain("callable-nesting-depth");
	});

	test("uses the average of body lines and SLOC for minimum size", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations: ViolationContract[] = [];
		const metrics = new CallableMetrics(
			violations,
			"average.ts",
			test_fixture._ast_nodes.callable_node({
				name: "averageFunction",
				start: 0,
				end: 2,
				lines: 2,
				sloc: 3,
				argument_count: 0,
				characters: 101,
				control_flow_depth: 0,
				exception_only: false,
				visibility: "public",
			}),
			false,
			new LintStageTimer(),
		);
		metrics.append_callable_metrics();

		expect(violations.map((item) => item.message())).toContain("function is too short");
	});

	test("detects class and function ownership mix from source code", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const callable_violations: ViolationContract[] = [];
		const short_callable = new CallableMetrics(
			callable_violations,
			"mixed.ts",
			test_fixture._ast_nodes.callable_node({
				name: "build",
				start: 1,
				end: 1,
				lines: 1,
				sloc: 1,
				argument_count: 0,
				characters: 20,
				control_flow_depth: 0,
				exception_only: false,
				visibility: "public",
			}),
			false,
			new LintStageTimer(),
		);
		short_callable.append_callable_metrics();
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"mixed.ts": "class Service { public read(): number { return 1; } }\nfunction build(): number { return 1; }",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const mixed = violations.filter((violation) => violation.rule_id() === "mixed-module");
		expect({
			callable_messages: callable_violations.map((item) => item.message()),
			count: mixed.length,
			lines: mixed.map((item) => item.line()),
			messages: mixed.map((item) => item.message().includes("mixing classes and functions")),
		}).toEqual({ callable_messages: [], count: 1, lines: [1], messages: [true] });
	});

	test("keeps imported interfaces independent from same-named classes", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const callable_violations: ViolationContract[] = [];
		const short_callable = new CallableMetrics(
			callable_violations,
			"use.ts",
			test_fixture._ast_nodes.callable_node({
				name: "use",
				start: 1,
				end: 1,
				lines: 1,
				sloc: 1,
				argument_count: 0,
				characters: 20,
				control_flow_depth: 0,
				exception_only: false,
				visibility: "public",
			}),
			false,
			new LintStageTimer(),
		);
		short_callable.append_callable_metrics();
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"port.ts": "export interface Item { value: number; }",
				"use.ts": [
					"import type { Item } from './port';",
					"export function use(value: Item): number { return value.value; }",
				].join("\n"),
				"other.ts": "export class Item { public value = 1; }",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const use_boundary_violations = violations.filter(
			(violation) => violation.file() === "use.ts" && violation.rule_id() === "project-type-boundary",
		);

		expect({
			callable_messages: callable_violations.map((item) => item.message()),
			boundary_violations: use_boundary_violations,
		}).toEqual({ callable_messages: [], boundary_violations: [] });
	});

	test("detects mixed ownership for the ignored Facebook API path", () => {
		const file = "scripts/webpage/src/facebook/facebook-api.ts";
		const text =
			'import { External } from "external";\nexport class Api {}\nexport function create_api() { return new Api(); }';
		const source_file = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const registry_factory = ast_file_fixture.registry_factory();
		const ast_adapters = new TypeScriptAstAdapters();
		const adapter_dependencies = ast_adapters.dependencies();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), adapter_dependencies),
			registry_factory,
			adapter_dependencies,
			new NodePathAdapter(),
		);
		registry.initialize();
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: adapter_dependencies,
		});
		scenario.append_tree(registry.build(text));
		expect(
			scenario
				.state()
				.project.rule_scope.source_files("typescript")
				.map((source) => source.relative_path),
		).toEqual([file]);
		expect(scenario.rule_ids()).toContain("mixed-module");
	});
});
