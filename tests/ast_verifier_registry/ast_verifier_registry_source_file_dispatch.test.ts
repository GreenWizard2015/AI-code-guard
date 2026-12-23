import { describe, expect, test } from "@jest/globals";
import { ASTVerifierRegistry } from "src/ast_verifier_registry";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { LintStageTimer } from "src/lint_stage_timer";
import { RULE_IDS } from "src/linting/constants";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptArrayStateRules } from "src/rules/typescript/syntax-rules/types/array_state/type_script_array_state_rules";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";
import { ASTVerifierTestContext } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_context";
import ts from "typescript";

describe("ast verifier registry source file dispatch", () => {
	test.each([
		{
			scenario: "AST-derived file diagnostics",
			file_name: "file-scope-rules.ts",
			text: [
				"namespace Records {}",
				"export const active = true;",
				"type FirstShape = { value: string };",
				"type SecondShape = { value: string };",
			].join("\n"),
			expected: ["typescript-namespace-file", "duplicate-type-shape"],
			unexpected: [],
			counts: [],
		},
		{
			scenario: "nested declarations",
			file_name: "nested-declarations.ts",
			text: [
				"function create() {",
				"  class Inner {}",
				"  type Local = string;",
				"  interface LocalContract {}",
				"}",
			].join("\n"),
			expected: [],
			unexpected: [],
			counts: [
				{ rule_id: "nested-class", count: 1 },
				{ rule_id: "nested-type", count: 1 },
			],
		},
		{
			scenario: "source aggregates",
			file_name: "source-aggregates.ts",
			text: [
				"class Worker {}",
				"function build(): void {}",
				"const pending = new Map<string, string>();",
				"function enqueue(key: string, value: string): void { pending.set(key, value); }",
				"function remove(key: string): void { pending.delete(key); }",
				"function _Cache_load(): void {}",
				"function _Cache_save(): void {}",
				"const = ;",
			].join("\n"),
			expected: ["mixed-module", "hidden-global-state", "class-like-prefix", "parse-error"],
			unexpected: [],
			counts: [],
		},
		{
			scenario: "class file summaries",
			file_name: "classes.ts",
			text: "class First {}\nclass Second {}",
			expected: ["top-level-classes"],
			unexpected: [],
			counts: [],
		},
		{
			scenario: "exception file summaries",
			file_name: "errors.ts",
			text: "class LocalError extends Error {}",
			expected: ["exception-grouping"],
			unexpected: [],
			counts: [],
		},
		{
			scenario: "top-level function declaration",
			file_name: "exception-grouping.ts",
			text: "function run(): void {}\nclass LocalError extends Error {}",
			expected: [],
			unexpected: ["exception-grouping"],
			counts: [],
		},
		{
			scenario: "arrow function binding",
			file_name: "exception-grouping.ts",
			text: "const run = (): void => {};\nclass LocalError extends Error {}",
			expected: [],
			unexpected: ["exception-grouping"],
			counts: [],
		},
		{
			scenario: "function expression binding",
			file_name: "exception-grouping.ts",
			text: "const run = function (): void {};\nclass LocalError extends Error {}",
			expected: [],
			unexpected: ["exception-grouping"],
			counts: [],
		},
		{
			scenario: "nested function declaration",
			file_name: "exception-grouping.ts",
			text: "if (true) { function run(): void {} }\nclass LocalError extends Error {}",
			expected: ["exception-grouping"],
			unexpected: [],
			counts: [],
		},
		{
			scenario: "callable AST node rules",
			file_name: "callable-node-rules.ts",
			text: [
				`function inspect(): void { ${Array.from({ length: 30 }, () => "if (ready) { run(); }").join(" ")} }`,
				"const value = root.one.two.three.four.five;",
				"class State {",
				"  private value: string;",
				"  prepare(): void { this.value = 'ready'; }",
				"  run(): void { consume(this.value); }",
				"}",
			].join("\n"),
			expected: ["callable-branch-count", "attribute-depth", "temporal-coupling"],
			unexpected: [],
			counts: [],
		},
		{
			scenario: "TypeScript type diagnostics",
			file_name: "type-rules.ts",
			text: [
				"type Nested = Map<string, Map<string, number>>;",
				"type Handler = (first: string, second: string, third: string, fourth: string) => void;",
			].join("\n"),
			expected: [RULE_IDS.nested_generic_type, RULE_IDS.callable_type_alias, RULE_IDS.callback_contract_size],
			unexpected: [],
			counts: [],
		},
		{
			scenario: "catch and retry diagnostics",
			file_name: "catch-retry-rules.ts",
			text: [
				"try { run(); } catch (error) { throw new Error('replacement'); throw new Error('replacement'); }",
				"try {} catch {}",
				"while (true) { try { run(); } catch { continue; } }",
			].join("\n"),
			expected: [
				"empty-error-handler",
				"error-context-loss",
				RULE_IDS.duplicate_error_translation,
				"retry-without-ownership",
			],
			unexpected: [],
			counts: [],
		},
	])("dispatches $scenario through the source-file verifier", ({ file_name, text, expected, unexpected, counts }) => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const source_file = ts.createSourceFile(file_name, text, ts.ScriptTarget.Latest, true);
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			ast_file_fixture.registry_factory(),
			ast_adapter_factory.dependencies(),
			new NodePathAdapter(),
		);
		registry.initialize();
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapter_factory.dependencies(),
		});
		scenario.append_tree(registry.build(text));
		const rule_ids = scenario.rule_ids();

		const missing_expected = expected.filter((rule_id) => !rule_ids.includes(rule_id));
		const present_unexpected = unexpected.filter((rule_id) => rule_ids.includes(rule_id));
		const counts_match = counts.every(
			({ rule_id, count }) => rule_ids.filter((candidate) => candidate === rule_id).length === count,
		);
		expect({ missing_expected, present_unexpected, counts_match }).toEqual({
			missing_expected: [],
			present_unexpected: [],
			counts_match: true,
		});
	});

	test("dispatches file-context private-access and Jest diagnostics through the source-file verifier", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const source_file = ts.createSourceFile(
			"tests/private-access.test.ts",
			[
				"class Vault { private token: string; }",
				"const vault = new Vault();",
				"vault.token;",
				"describe('suite', () => {",
				"  test('small callback', () => {",
				"    expect(true).toBe(true);",
				"    const trailing = true;",
				"  });",
				"});",
			].join("\n"),
			ts.ScriptTarget.Latest,
			true,
		);
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			ast_file_fixture.registry_factory(),
			ast_adapter_factory.dependencies(),
			new NodePathAdapter(),
		);
		registry.initialize();
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapter_factory.dependencies(),
		});
		scenario.append_tree(registry.build(source_file.text));

		expect(scenario.rule_ids()).toEqual(expect.arrayContaining(["private-member", "typescript-jest-test-ending"]));
	});

	test("dispatches file-level AST diagnostics through the SourceFile verifier", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const imports = Array.from({ length: 21 }, (_, index) => `import "module-${index}";`);
		const statements = [
			...imports,
			"import { Item } from 'item';",
			"export { Item };",
			"class Adapter {}",
			"const adapter = new Adapter();",
			"function execute(): void {}",
		];
		const text = statements.join("\n");
		const source_file = ts.createSourceFile("module.ts", text, ts.ScriptTarget.Latest, true);
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			ast_file_fixture.registry_factory(),
			ast_adapter_factory.dependencies(),
			new NodePathAdapter(),
		);
		registry.initialize();
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapter_factory.dependencies(),
		});
		scenario.append_tree(registry.build(text));

		const rule_ids = new Set(scenario.rule_ids());
		expect({
			import_fan_out: rule_ids.has("import-fan-out"),
			reexports: rule_ids.has("reexports"),
			singleton: rule_ids.has("singleton"),
			function_placement: rule_ids.has("free-function-outside-entry-point"),
			responsibilities: rule_ids.has("responsibilities"),
		}).toEqual({
			import_fan_out: true,
			reexports: true,
			singleton: true,
			function_placement: true,
			responsibilities: true,
		});
	});

	test("dispatches function file type diagnostics through the source-file verifier", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const functions_file = ts.createSourceFile("functions.ts", "type Result = string;", ts.ScriptTarget.Latest, true);
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			ast_file_fixture.registry_factory(),
			ast_adapter_factory.dependencies(),
			new NodePathAdapter(),
		);
		registry.initialize();
		const functions_scenario = new ASTVerifierTestContext({
			source_file: functions_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapter_factory.dependencies(),
		});
		functions_scenario.append_tree(registry.build(functions_file.text));
		expect(functions_scenario.rule_ids()).toContain("functions-file-type-declaration");
	});
});
