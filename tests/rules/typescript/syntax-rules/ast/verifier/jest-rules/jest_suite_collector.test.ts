import { describe, expect, test } from "@jest/globals";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptStaticExpressionOperations } from "src/parser/type_script_static_expression_operations";
import { TypeScriptStaticExpressionValues } from "src/parser/type_script_static_expression_values";
import { TypeScriptObjectAliasDeclarationIndex } from "src/parser/typescript-aliases/type_script_object_alias_declaration_index";
import { JestSuiteCollector } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_suite_collector";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { TypeScriptStaticExpressionScopeIndex } from "src/parser/type_script_static_expression_scope_index";
import ts from "typescript";

describe("Jest suite collection", () => {
	test("keeps nested tests out of their parent suite", () => {
		const source_file = ts.createSourceFile(
			"suite.test.ts",
			"describe('outer', () => { test('first', () => { describe('nested', () => { test('inside', () => {}); }); }); test('second', () => {}); });",
			ts.ScriptTarget.Latest,
			true,
		);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const declarations = new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies());
		const expression_names = new TypeScriptExpressionNames();
		const ast_adapters = ast_adapter_factory.dependencies();
		const expression_aliases = new TypeScriptExpressionAliases(
			"",
			declarations,
			expression_names,
			ast_adapters.expressions,
		);
		const static_expression_values = new TypeScriptStaticExpressionValues(
			new TypeScriptStaticExpressionOperations(expression_names, ast_adapters.expressions),
			new TypeScriptStaticExpressionScopeIndex(ast_adapters.typescript),
			expression_names,
			expression_aliases,
			declarations,
		);
		const collector = new JestSuiteCollector(
			new TypeScriptExpressionAliases("describe", declarations, expression_names, ast_adapters.expressions),
			new TypeScriptExpressionAliases("test", declarations, expression_names, ast_adapters.expressions),
			new TypeScriptExpressionAliases("it", declarations, expression_names, ast_adapters.expressions),
			static_expression_values,
			ast_adapters,
		);
		const suites = collector.suites(source_file);

		expect(suites.map((suite) => ({ nested: suite.nested, test_count: suite.tests.length }))).toEqual([
			{ nested: false, test_count: 2 },
			{ nested: true, test_count: 1 },
		]);
	});

	test("resolves suite aliases and data-driven tests", () => {
		const source_file = ts.createSourceFile(
			"aliased-suite.test.ts",
			"const suite = describe; suite.each([[1]])('outer', () => { test.each([[2]])('row', () => {}); });",
			ts.ScriptTarget.Latest,
			true,
		);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const declarations = new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies());
		const expression_names = new TypeScriptExpressionNames();

		const ast_adapters = ast_adapter_factory.dependencies();
		const expression_aliases = new TypeScriptExpressionAliases(
			"",
			declarations,
			expression_names,
			ast_adapters.expressions,
		);
		const static_expression_values = new TypeScriptStaticExpressionValues(
			new TypeScriptStaticExpressionOperations(expression_names, ast_adapters.expressions),
			new TypeScriptStaticExpressionScopeIndex(ast_adapters.typescript),
			expression_names,
			expression_aliases,
			declarations,
		);
		const collector = new JestSuiteCollector(
			new TypeScriptExpressionAliases("describe", declarations, expression_names, ast_adapters.expressions),
			new TypeScriptExpressionAliases("test", declarations, expression_names, ast_adapters.expressions),
			new TypeScriptExpressionAliases("it", declarations, expression_names, ast_adapters.expressions),
			static_expression_values,
			ast_adapters,
		);
		const suites = collector.suites(source_file);

		expect(suites.map((suite) => ({ nested: suite.nested, test_count: suite.tests.length }))).toEqual([
			{ nested: false, test_count: 1 },
		]);
	});

	test("resolves namespace-imported describe members", () => {
		const source_file = ts.createSourceFile(
			"namespace-suite.test.ts",
			[
				'import * as jest_api from "@jest/globals";',
				"jest_api.describe('property', () => { test('first', () => {}); });",
				"jest_api['describe']('element', () => { test('second', () => {}); });",
				"jest_api[`describe`]('template', () => { test('third', () => {}); });",
			].join("\n"),
			ts.ScriptTarget.Latest,
			true,
		);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const declarations = new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies());
		const expression_names = new TypeScriptExpressionNames();

		const ast_adapters = ast_adapter_factory.dependencies();
		const expression_aliases = new TypeScriptExpressionAliases(
			"",
			declarations,
			expression_names,
			ast_adapters.expressions,
		);
		const static_expression_values = new TypeScriptStaticExpressionValues(
			new TypeScriptStaticExpressionOperations(expression_names, ast_adapters.expressions),
			new TypeScriptStaticExpressionScopeIndex(ast_adapters.typescript),
			expression_names,
			expression_aliases,
			declarations,
		);
		const collector = new JestSuiteCollector(
			new TypeScriptExpressionAliases("describe", declarations, expression_names, ast_adapters.expressions),
			new TypeScriptExpressionAliases("test", declarations, expression_names, ast_adapters.expressions),
			new TypeScriptExpressionAliases("it", declarations, expression_names, ast_adapters.expressions),
			static_expression_values,
			ast_adapters,
		);

		const suite_test_counts = collector.suites(source_file).map((suite) => suite.tests.length);
		expect(suite_test_counts).toHaveLength(3);
		expect(suite_test_counts.every((count) => count === 1)).toBe(true);
	});
});
