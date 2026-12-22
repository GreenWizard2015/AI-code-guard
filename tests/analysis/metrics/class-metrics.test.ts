import { describe, expect, test } from "@jest/globals";
import { ClassStructureReporter } from "src/analysis/metrics/class_structure_reporter";
import { EMPTY_MUTATED_FIELDS } from "src/constants";
import { LintFileName } from "src/core/context/lint_file_name";
import { LintStageTimer } from "src/lint_stage_timer";
import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import type { ViolationContract } from "src/reporting_protocols";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

describe("normalized AST class metrics", () => {
	test("accepts stateless project contract and AdapterProtocol implementations but reports unrelated stateless classes", () => {
		const file = "rule.ts";
		const text = [
			"interface ASTSourceRuleContract { active_for(code: string): boolean; }",
			"interface IOContract { file(path: string): string; }",
			"interface NodeFactoryAdapterProtocol { create(source: string): string; }",
			"class RetryRule implements ASTSourceRuleContract { active_for(code: string): boolean { return code.length > 0; } }",
			"class MemoryIO implements IOContract { file(path: string): string { return path; } }",
			"class NodeFactory implements NodeFactoryAdapterProtocol { create(source: string): string { return source; } }",
			"class StatelessHelper { run(): void {} }",
		].join("\n");
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_options = ast_file_fixture.options(file, text);
		const source = new TypeScriptAstFile(file, text, ast_options);
		const violations: ViolationContract[] = [];
		for (const node of source.normalized().source.classes) {
			const reporter = new ClassStructureReporter({
				stage_timer: new LintStageTimer(),
				violations,
				file_name: new LintFileName("rule.ts"),
				node,
				suppress_short_class: false,
				mutated_readonly_fields: EMPTY_MUTATED_FIELDS,
				project_class_names: new Set(),
				project_contract_names: new Set(["ASTSourceRuleContract", "IOContract"]),
				project_alias_names: new Set(),
				class_state: {
					constructor_injected_state: false,
					inherited_instance_state: false,
					inherited_state_names: new Set<string>(),
				},
			});

			reporter.report_design();
		}

		const stateless_violations = violations.filter((item) => item.rule_id() === "stateless-class");
		expect(stateless_violations).toHaveLength(1);
		const lines_by_position = stateless_violations.map((item) => item.line());
		expect(lines_by_position).toEqual([7]);
	});

	test("exempts short AdapterProtocol implementations from the class minimum", () => {
		const file = "adapter.ts";
		const text = [
			"interface TinyAdapterProtocol { run(): void; }",
			"class TinyAdapter implements TinyAdapterProtocol { run(): void {} }",
		].join("\n");
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const source = new TypeScriptAstFile(file, text, fixture.options(file, text));
		const violations: ViolationContract[] = [];
		for (const node of source.normalized().source.classes) {
			const reporter = new ClassStructureReporter({
				stage_timer: new LintStageTimer(),
				violations,
				file_name: new LintFileName(file),
				node,
				suppress_short_class: false,
				mutated_readonly_fields: EMPTY_MUTATED_FIELDS,
				project_class_names: new Set(node.structure.base_class_names),
				project_contract_names: new Set(node.structure.interfaces ?? []),
				project_alias_names: new Set(),
				class_state: {
					constructor_injected_state: false,
					inherited_instance_state: false,
					inherited_state_names: new Set<string>(),
				},
			});
			reporter.report_sizes();
		}

		expect(violations.map((item) => item.rule_id())).not.toContain("class-min-size");
	});

	test("exempts the stateful module match result adapter from the class minimum", () => {
		const file = "module_match_result.ts";
		const text = [
			"interface TypeScriptModuleMatchResultAdapterProtocol<Value> {",
			"  visit<Result>(matched: (value: Value) => Result, unmatched: () => Result): Result;",
			"}",
			"class TypeScriptModuleMatchResult<Value> implements TypeScriptModuleMatchResultAdapterProtocol<Value> {",
			"  private readonly matched_values: ReadonlyMap<boolean, Value>;",
			"  public constructor(matched_values: ReadonlyMap<boolean, Value>) { this.matched_values = matched_values; }",
			"  public visit<Result>(matched: (value: Value) => Result, unmatched: () => Result): Result {",
			"    for (const value of this.matched_values.values()) { return matched(value); }",
			"    return unmatched();",
			"  }",
			"}",
		].join("\n");
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const source = new TypeScriptAstFile(file, text, fixture.options(file, text));
		const violations: ViolationContract[] = [];
		for (const node of source.normalized().source.classes) {
			const reporter = new ClassStructureReporter({
				stage_timer: new LintStageTimer(),
				violations,
				file_name: new LintFileName(file),
				node,
				suppress_short_class: false,
				mutated_readonly_fields: EMPTY_MUTATED_FIELDS,
				project_class_names: new Set(),
				project_contract_names: new Set(["TypeScriptModuleMatchResultAdapterProtocol"]),
				project_alias_names: new Set(),
				class_state: {
					constructor_injected_state: false,
					inherited_instance_state: false,
					inherited_state_names: new Set<string>(),
				},
			});
			reporter.report_sizes();
		}

		expect(violations.map((item) => item.rule_id())).not.toContain("class-min-size");
	});

	test("reports short class and method metrics from normalized nodes", () => {
		const long_literal = "x".repeat(101);
		const file = "service.ts";
		const text = `class Service {\n run(): void { const value = '${long_literal}'; }\n}`;
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_options = ast_file_fixture.options(file, text);
		const source = new TypeScriptAstFile(file, text, ast_options);
		const normalized_ast = source.normalized();
		const violations: ViolationContract[] = [];
		const file_name = new LintFileName("service.ts");
		for (const node of normalized_ast.source.classes) {
			const class_structure_reporter = new ClassStructureReporter({
				stage_timer: new LintStageTimer(),
				violations,
				file_name,
				node,
				suppress_short_class: false,
				mutated_readonly_fields: EMPTY_MUTATED_FIELDS,
				project_class_names: new Set(node.structure.base_class_names),
				project_contract_names: new Set(node.structure.interfaces ?? []),
				project_alias_names: new Set(),
				class_state: {
					constructor_injected_state: false,
					inherited_instance_state: false,
					inherited_state_names: new Set<string>(),
				},
			});
			class_structure_reporter.report_class_methods();
			class_structure_reporter.report_sizes();
		}

		expect(violations.map((item) => item.message())).toEqual(
			expect.arrayContaining([
				expect.stringContaining("class is too short"),
				expect.stringContaining("method is too short"),
			]),
		);
	});

	test("reports argument metrics from normalized class methods", () => {
		const file = "service.ts";
		const text = "class Service {\n run(a, b, c, d, e, f): void {}\n}";
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_options = ast_file_fixture.options(file, text);
		const source = new TypeScriptAstFile(file, text, ast_options);
		const normalized_ast = source.normalized();
		const violations: ViolationContract[] = [];
		const file_name = new LintFileName("service.ts");
		for (const node of normalized_ast.source.classes) {
			const class_structure_reporter = new ClassStructureReporter({
				stage_timer: new LintStageTimer(),
				violations,
				file_name,
				node,
				suppress_short_class: false,
				mutated_readonly_fields: EMPTY_MUTATED_FIELDS,
				project_class_names: new Set(node.structure.base_class_names),
				project_contract_names: new Set(node.structure.interfaces ?? []),
				project_alias_names: new Set(),
				class_state: {
					constructor_injected_state: false,
					inherited_instance_state: false,
					inherited_state_names: new Set<string>(),
				},
			});
			class_structure_reporter.report_class_methods();
			class_structure_reporter.report_sizes();
		}

		expect(violations.map((item) => item.message())).toEqual(
			expect.arrayContaining([expect.stringContaining("function has too many arguments (found 6)")]),
		);
	});
});
