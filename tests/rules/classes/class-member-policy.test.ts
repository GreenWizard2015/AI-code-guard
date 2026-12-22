import { describe, expect, test } from "@jest/globals";
import { TEST_PATH_SUFFIXES } from "src/constants";
import { ClassReferenceMetric } from "src/rules/classes/class_reference_metric";
import { TestPathSyntax } from "src/test_path_syntax";
import type { AstClassNode } from "src/types";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TestFixture } from "tests/core/test-fixture";

describe("coding-lint class member policy", () => {
	test("extracts declared class field types", () => {
		const metric = new ClassReferenceMetric(new TestPathSyntax(TEST_PATH_SUFFIXES));
		const class_node: AstClassNode = {
			identity: { name: "Service", start: 0, end: 1, lines: 1, sloc: 1 },
			structure: { methods: [], interfaces: [], base_class_names: [], dependencies: [] },
			classification: { extends_external_class: false, is_data_class: false, type_contract: false, protocol: false },
			field_analysis: {
				callback_fields: 0,
				inline_callback_fields: 0,
				fields: [],
				untyped_fields: [],
			},
		};
		const class_names = metric.class_names(class_node);

		expect(class_names).toEqual([]);
	});

	test("does not apply production mutability rules to test doubles", () => {
		const source_text =
			'class TestElement {\n  id = "";\n  focused = false;\n  focus(): void {\n    this.focused = true;\n  }\n}';
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{ "tests/dom-kit/element.ts": source_text },
			(configuration, options, mode) => configuration.lint_report(options, mode).report.violations,
		);
		const messages = violations.map((violation) => violation.message());

		expect({
			readonly_fields: messages.includes("TypeScript class fields should be readonly"),
			external_field_mutations: messages.includes("avoid assigning class fields outside constructors"),
		}).toEqual({ readonly_fields: false, external_field_mutations: false });
	});

	test("reports production class member policy", () => {
		const source_text = 'class Service { value = ""; constructor() {} run(): void {} }';
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{ "src/service.ts": source_text },
			(configuration, options, mode) => configuration.lint_report(options, mode).report.violations,
		);
		const rule_ids = violations.map((violation) => violation.rule_id());

		expect({
			explicit_visibility: rule_ids.filter((rule_id) => rule_id === "typescript-explicit-visibility").length,
			mutable_field: rule_ids.includes("typescript-mutable-field"),
		}).toEqual({ explicit_visibility: 3, mutable_field: true });
	});

	test("keeps flat production source free of nested-class diagnostics", () => {
		const source_text = 'class Service { value = ""; constructor() {} run(): void {} }';
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{ "src/service.ts": source_text },
			(configuration, options, mode) => configuration.lint_report(options, mode).report.violations,
		);
		const nested_class_diagnostics = violations.filter((violation) => violation.rule_id() === "nested-class");

		expect(nested_class_diagnostics).toEqual([]);
	});
});
