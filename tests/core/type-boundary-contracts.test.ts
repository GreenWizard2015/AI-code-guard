import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import "src/rules/typescript/syntax-rules/types/rest_union/rest_union_rule";
import "src/rules/typescript/syntax-rules/runtime/type_script_basic_rules";
import { describe, expect, test } from "@jest/globals";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { TestFixture } from "tests/core/test-fixture";
describe("coding-lint type contracts", () => {
	test("rejects constructor equality checks as repeated runtime type checks", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const lint_configuration = test_fixture.lint_configuration();
		const violations = test_fixture.with_lint_request(
			lint_configuration,
			{
				"error-kind-reader.ts": [
					"class ErrorKindReader {",
					"  private readonly _error: Error;",
					"  public constructor(error: Error) { this._error = error; }",
					"  public is_error(): boolean { return this._error.constructor === Error; }",
					"  public is_type_error(): boolean { return this._error.constructor === TypeError; }",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) => {
				return LintRunConfiguration.prototype.lint_report.call(production_lint_configuration, options, mode).report
					.violations;
			},
		);

		expect(violations.filter((item) => item.rule_id() === "typescript-instanceof")).toHaveLength(2);
	});

	test("rejects overloaded callable type signatures", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"src/core/callable-overload.ts": [
					"type CallableValueEncoder = {",
					"  (value: string): string;",
					"  (value: number): string;",
					"};",
					"class ValueEncoder {",
					"  private readonly _encode: CallableValueEncoder;",
					"  public constructor(encode: CallableValueEncoder) { this._encode = encode; }",
					"  public encode_text(value: string): string { return this._encode(value); }",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) => {
				return LintRunConfiguration.prototype.lint_report.call(production_lint_configuration, options, mode).report
					.violations;
			},
		);

		expect(violations.filter((item) => item.rule_id() === "typescript-overload")).toHaveLength(2);
	});

	test("rejects unknown parameter and aliased boundary types", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"unknown-parameter.ts": "function parse_value(value: unknown): string { return String(value); }",
				"unknown-alias.ts": [
					"type UnknownAlias = unknown;",
					"function parse_value(value: UnknownAlias): UnknownAlias { return value; }",
				].join("\n"),
				"unbounded-alias.ts": [
					"type UnknownAlias = unknown;",
					"function read_value(value: UnknownAlias): UnknownAlias { return value; }",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) => {
				return LintRunConfiguration.prototype.lint_report.call(production_lint_configuration, options, mode).report
					.violations;
			},
		);

		const unknown_parameter = violations.filter((item) => item.rule_id() === "typescript-unknown-parameter-type");
		const aliased_unknown = violations.filter((item) => item.file() === "unknown-alias.ts");
		const type_info = aliased_unknown.filter((item) => item.rule_id() === "type-info");
		const unknown_alias_parameters = aliased_unknown.filter(
			(item) => item.rule_id() === "typescript-unknown-parameter-type",
		);
		const unbounded_alias = violations.filter(
			(item) => item.rule_id() === "unbounded-type" && item.file() === "unbounded-alias.ts",
		);
		const unbounded_alias_locations = unbounded_alias.map((item) => `${item.file()}:${item.line()}`);
		const unbounded_alias_location_counts = new Map<string, number>();
		for (const location of unbounded_alias_locations) {
			unbounded_alias_location_counts.set(location, (unbounded_alias_location_counts.get(location) ?? 0) + 1);
		}
		expect({
			unknown_parameter_count: unknown_parameter.length,
			unknown_parameter: Object.fromEntries(
				unknown_parameter.map((item) => [item.file(), { line: item.line(), message: item.message() }]),
			),
			type_info_findings: type_info.map((item) => ({ file: item.file(), line: item.line(), message: item.message() })),
			unknown_alias_parameters: unknown_alias_parameters.map(
				(item) => `${item.file()}:${item.line()}:${item.message()}`,
			),
			unbounded_alias_locations: unbounded_alias_location_counts,
		}).toEqual({
			unknown_parameter_count: 3,
			unknown_parameter: {
				"unbounded-alias.ts": { line: 2, message: 'parameter "value" must not use unknown' },
				"unknown-alias.ts": { line: 2, message: 'parameter "value" must not use unknown' },
				"unknown-parameter.ts": { line: 1, message: 'parameter "value" must not use unknown' },
			},
			type_info_findings: [
				expect.objectContaining({ file: "unknown-alias.ts" }),
				expect.objectContaining({ file: "unknown-alias.ts" }),
			],
			unknown_alias_parameters: ['unknown-alias.ts:2:parameter "value" must not use unknown'],
			unbounded_alias_locations: new Map(Object.entries({ "unbounded-alias.ts:1": 1, "unbounded-alias.ts:2": 2 })),
		});
	});
	test.each([
		{ method_name: "is_array_pattern", api_name: "isArrayBindingPattern", type_name: "ArrayBindingPattern" },
		{ method_name: "is_object_pattern", api_name: "isObjectBindingPattern", type_name: "ObjectBindingPattern" },
		{ method_name: "is_declaration_list", api_name: "isVariableDeclarationList", type_name: "VariableDeclarationList" },
		{ method_name: "is_type_alias", api_name: "isTypeAliasDeclaration", type_name: "TypeAliasDeclaration" },
		{ method_name: "is_type_literal", api_name: "isTypeLiteralNode", type_name: "TypeLiteralNode" },
		{ method_name: "is_array_type", api_name: "isArrayTypeNode", type_name: "ArrayTypeNode" },
		{ method_name: "is_intersection_type", api_name: "isIntersectionTypeNode", type_name: "IntersectionTypeNode" },
		{ method_name: "is_literal_type", api_name: "isLiteralTypeNode", type_name: "LiteralTypeNode" },
		{ method_name: "is_parenthesized_type", api_name: "isParenthesizedTypeNode", type_name: "ParenthesizedTypeNode" },
		{ method_name: "is_type_reference", api_name: "isTypeReferenceNode", type_name: "TypeReferenceNode" },
		{ method_name: "is_union_type", api_name: "isUnionTypeNode", type_name: "UnionTypeNode" },
	])(
		"keeps project protocol guards visible for direct adapter delegate aliases $method_name",
		({ method_name, api_name, type_name }) => {
			const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
			const source = [
				'import ts from "typescript";',
				`interface SyntaxNodeAdapterProtocol { ${method_name}(node: ts.Node): node is ts.${type_name}; }`,
				`class SyntaxNodeAdapter implements SyntaxNodeAdapterProtocol { ${method_name}(node: ts.Node): node is ts.${type_name} { return ts.${api_name}(node); } }`,
			].join("\n");
			const violations = test_fixture.with_lint_request(
				test_fixture.lint_configuration(),
				{ "adapter.ts": source },
				(production_lint_configuration, options, mode) => {
					return LintRunConfiguration.prototype.lint_report.call(production_lint_configuration, options, mode).report
						.violations;
				},
			);

			expect(violations.filter((item) => item.rule_id() === "typescript-type-guard")).toHaveLength(1);
		},
	);
});
