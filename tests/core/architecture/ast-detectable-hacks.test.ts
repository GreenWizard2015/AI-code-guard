import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { TypeScriptPrecomputedRuleResults } from "src/core/project-context/type_script_precomputed_rule_results";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { LintStageTimer } from "src/lint_stage_timer";
import { CodingRuleLinter } from "src/linting/file_linting/coding_rule_linter";
import { SourceFileAst } from "src/linting/orchestration/runtime/file_linting/source_file_ast";
import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import { TypeScriptPrecomputedRuleResultsMode } from "src/typescript_analysis_protocols";
import { TestFixture } from "tests/core/test-fixture";
import { ASTVerifierTestContext } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_context";

describe("AST-detectable implementation hacks", () => {
	const source_file_map_cache = new SourceFileMapCache();
	test("detects callable object literals", () => {
		const source_text = [
			"interface Base { run(): void; }",
			"type DerivedContract = Base & { extra(): void };",
			"declare const callables: DerivedContract;",
			"const { run } = callables;",
			"const service = { run };",
			"type Union = Base | { extra(): void }; declare const union_callables: Union; const { run: union_run } = union_callables; const union_service = { union_run };",
			"interface DerivedInterface extends Base {} declare const inherited: DerivedInterface; const { run: inherited_run } = inherited; const inherited_service = { inherited_run };",
			'class Callables { run(): void {} } const { run: class_run } = new Callables(); const class_service = { class_run }; const instance = new Callables(); const { run: instance_run } = instance; const instance_service = { instance_run }; class StaticCallables { static run(): void {} } const { run: static_run } = StaticCallables; const static_service = { static_run }; const Factory = StaticCallables; const { run: static_alias_run } = Factory; const static_alias_service = { static_alias_run }; class BaseClass { inherited(): void {} } class DerivedClass extends BaseClass {} const { inherited: inherited_class_run } = new DerivedClass(); const inherited_class_service = { inherited_class_run }; class ComputedCallables { ["computed_run"](): void {} } const { computed_run } = new ComputedCallables(); const computed_service = { computed_run }; class NumericCallables { [0](): void {} } const { 0: numeric_run } = new NumericCallables(); const numeric_service = { 0: numeric_run }; const computed_key = "aliased_run"; class AliasComputedCallables { [computed_key](): void {} } const { aliased_run } = new AliasComputedCallables(); const aliased_computed_service = { aliased_run }; const [array_key] = ["array_run"]; class ArrayComputedCallables { [array_key](): void {} } const { array_run } = new ArrayComputedCallables(); const array_computed_service = { array_run }; const { object_key } = { object_key: "object_run" }; class ObjectComputedCallables { [object_key](): void {} } const { object_run } = new ObjectComputedCallables(); const object_computed_service = { object_run }; const object_source = ({ object_key: "aliased_object_run" }); const { object_key: aliased_object_key } = object_source; class AliasObjectComputedCallables { [aliased_object_key](): void {} } const { aliased_object_run } = new AliasObjectComputedCallables(); const aliased_object_service = { aliased_object_run }; const property_value = "aliased_property_run"; const property_source = { object_key: property_value }; const { object_key: property_alias_key } = property_source; class PropertyAliasComputedCallables { [property_alias_key](): void {} } const { aliased_property_run } = new PropertyAliasComputedCallables(); const property_alias_service = { aliased_property_run }; const computed_source = { ["computed_object_key"]: "computed_object_run" }; const { computed_object_key: computed_object_alias_key } = computed_source; class ComputedObjectPropertyCallables { [computed_object_alias_key](): void {} } const { computed_object_run } = new ComputedObjectPropertyCallables(); const computed_object_property_service = { computed_object_run }; const computed_object_key_alias = "aliased_computed_object_key"; const computed_alias_source = { [computed_object_key_alias]: "aliased_computed_object_run" }; const { aliased_computed_object_key: computed_alias_key } = computed_alias_source; class ComputedObjectAliasCallables { [computed_alias_key](): void {} } const { aliased_computed_object_run } = new ComputedObjectAliasCallables(); const computed_object_alias_service = { aliased_computed_object_run }; const spread_source = { ...{ spread_key: "spread_run" } }; const { spread_key: spread_alias_key } = spread_source; class SpreadObjectCallables { [spread_alias_key](): void {} } const { spread_run } = new SpreadObjectCallables(); const spread_object_service = { spread_run }; const spread_named = { spread_key: "named_spread_run" }; const spread_named_source = { ...spread_named }; const { spread_key: named_spread_key } = spread_named_source; class NamedSpreadObjectCallables { [named_spread_key](): void {} } const { named_spread_run } = new NamedSpreadObjectCallables(); const named_spread_service = { named_spread_run }; const [{ nested_key }] = [{ nested_key: "nested_run" }]; class NestedArrayObjectCallables { [nested_key](): void {} } const { nested_run } = new NestedArrayObjectCallables(); const nested_array_service = { nested_run }; const { outer: [nested_array_key] } = { outer: ["nested_array_run"] }; class NestedObjectArrayCallables { [nested_array_key](): void {} } const { nested_array_run } = new NestedObjectArrayCallables(); const nested_object_array_service = { nested_array_run }; const { ...rest_source } = { rest_key: "rest_run" }; const { rest_key: rest_alias_key } = rest_source; class RestObjectCallables { [rest_alias_key](): void {} } const { rest_run } = new RestObjectCallables(); const rest_object_service = { rest_run }; const [...array_rest] = ["array_rest_run"]; const [array_rest_key] = array_rest; class ArrayRestObjectCallables { [array_rest_key](): void {} } const { array_rest_run } = new ArrayRestObjectCallables(); const array_rest_service = { array_rest_run }; const spread_array_source = [...["spread_array_run"]]; const [...spread_array_keys] = spread_array_source; const [spread_array_key] = spread_array_keys; class ArraySpreadRestCallables { [spread_array_key](): void {} } const { spread_array_run } = new ArraySpreadRestCallables(); const spread_array_service = { spread_array_run }; const override_source = { ...{ override_key: "wrong" }, override_key: "override_run" }; const { override_key } = override_source; class SpreadOverrideCallables { [override_key](): void {} } const { override_run } = new SpreadOverrideCallables(); const spread_override_service = { override_run }; declare const object_condition: boolean; const conditional_source = object_condition ? { conditional_key: "conditional_run" } : { conditional_key: "conditional_run" }; const { conditional_key } = conditional_source; class ConditionalObjectCallables { [conditional_key](): void {} } const { conditional_run } = new ConditionalObjectCallables(); const conditional_object_service = { conditional_run }; declare const logical_condition: boolean; const logical_source = (logical_condition && { logical_key: "logical_run" }) || { logical_key: "logical_run" }; const { logical_key } = logical_source; class LogicalObjectCallables { [logical_key](): void {} } const { logical_run } = new LogicalObjectCallables(); const logical_object_service = { logical_run }; const comma_source = (void 0, { comma_key: "comma_run" }); const { comma_key } = comma_source; class CommaObjectCallables { [comma_key](): void {} } const { comma_run } = new CommaObjectCallables(); const comma_object_service = { comma_run }; const assign_source = Object.assign({ assign_key: "assign_run" }, {}); const { assign_key } = assign_source; class AssignObjectCallables { [assign_key](): void {} } const { assign_run } = new AssignObjectCallables(); const assign_object_service = { assign_run }; const object_alias = Object; const second_alias = object_alias; const alias_assign_source = second_alias.assign({ alias_assign_key: "alias_assign_run" }, {}); const { alias_assign_key } = alias_assign_source; class AliasAssignObjectCallables { [alias_assign_key](): void {} } const { alias_assign_run } = new AliasAssignObjectCallables(); const alias_assign_object_service = { alias_assign_run };',
		].join("\n");
		const ast_file = new TypeScriptAstFile("callable-object.ts", source_text);
		const source_file = ast_file.source_file_node();
		const source_ast = new SourceFileAst({
			file: "callable-object.ts",
			text: source_text,
			normalized_ast: ast_file.normalized(),
			source_file,
			source_resolver: source_file_map_cache.for_map(new Map()),
			traversal: new TypeScriptAstTraversal(source_file),
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Unavailable,
				new Map(),
			),
		});
		const context = new ASTVerifierTestContext({ source_file, project_names: [] });
		const state = context.state();
		const rule_scope = state.project.rule_scope;
		const linter = new CodingRuleLinter(rule_scope, ".", new SourceText(), state.project.project_names, false);
		const violations = linter.lint_typescript(source_ast, new LintStageTimer());

		expect(violations.filter((violation) => violation.rule_id() === "typescript-fake-object")).toHaveLength(30);
	});

	test("detects forwarding functions and methods", () => {
		const fixture = new TestFixture();

		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{
				"forwarding.ts": [
					"function update(id: string, title: string) {",
					"  return flow.update(id, title);",
					"}",
					"class Contact {",
					"  public close_contact_reason(): string {",
					"    return this.required_reason();",
					"  }",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.filter((violation) => violation.message() === "avoid proxy methods and forwarding functions"),
		).toHaveLength(2);
	});

	test("detects TypeScript re-export declarations", () => {
		const fixture = new TestFixture();

		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{
				"reexport.ts": ["export { Client } from './client';", "export type { ClientOptions } from './client';"].join(
					"\n",
				),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((violation) => violation.rule_id() === "reexports")).toHaveLength(2);
	});

	test("detects local exports of imported TypeScript bindings", () => {
		const fixture = new TestFixture();
		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{
				"local-reexport.ts": ["import { WebPageTabState } from './state';", "export { WebPageTabState };"].join("\n"),
				"state.ts": "export class WebPageTabState {}",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((violation) => violation.rule_id() === "reexports")).toHaveLength(1);
	});

	test("detects default exports of imported TypeScript bindings", () => {
		const fixture = new TestFixture();
		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{
				"default-reexport.ts": ["import { Client } from './client';", "export default Client;"].join("\n"),
				"client.ts": "export class Client {}",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((violation) => violation.rule_id() === "reexports")).toHaveLength(1);
	});

	test("detects exports of local aliases of imported TypeScript bindings", () => {
		const fixture = new TestFixture();
		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{
				"aliased-reexport.ts": [
					"import { Client } from './client';",
					"const client_alias = Client;",
					"export { client_alias };",
				].join("\n"),
				"client.ts": "export class Client {}",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((violation) => violation.rule_id() === "reexports")).toHaveLength(1);
	});

	test("detects module-level functions outside the exact root file", () => {
		const fixture = new TestFixture();

		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{
				"client.ts": "export function create_client(): number { return 1; }\n",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((violation) => violation.rule_id() === "free-function-outside-entry-point")).toHaveLength(
			1,
		);
	});

	test("rejects object literals returned as project classes or interfaces", () => {
		const fixture = new TestFixture();

		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{
				"contracts.ts": [
					"export interface User { name(): string; }",
					'export class Session { public id = "session"; public close(): void {} }',
				].join("\n"),
				"factory.ts": [
					"import { Session, User } from './contracts';",
					"type UserAlias = User;",
					'export function create_user(): User { return { name: () => "Ada" }; }',
					'export function create_user_alias(): UserAlias { return { name: () => "Ada" }; }',
					'export function create_session(): Session { return { id: "session", close: () => {} }; }',
				].join("\n"),
				"data.ts": [
					"type UserData = { name: string };",
					'export function create_data(): UserData { return { name: "Ada" }; }',
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((violation) => violation.rule_id() === "typescript-object-literal-return")).toHaveLength(
			3,
		);
	});

	test("applies class-like count and size limits to Jest suites", () => {
		const fixture = new TestFixture();
		const large_test_lines = [
			"describe('large', () => {",
			Array.from({ length: 140 }, (_, index) => `  const value_${index} = ${index};`).join("\n"),
			Array.from({ length: 16 }, (_, index) => `  test('test ${index}', () => {});`).join("\n"),
			"});",
		];
		const large_test_source = large_test_lines.join("\n");

		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{
				"tests/jest-small.test.ts": ["describe('small', () => {", "  test('only test', () => {});", "});"].join("\n"),
				"tests/jest-large.test.ts": large_test_source,
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.map((violation) => violation.rule_id())).toEqual(
			expect.arrayContaining([
				"test-min-count",
				"typescript-jest-max-size",
				"typescript-jest-min-size",
				"test-max-count",
			]),
		);
	});
});
