import { describe, expect, test } from "@jest/globals";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptStaticExpressionOperations } from "src/parser/type_script_static_expression_operations";
import { TypeScriptStaticExpressionScopeIndex } from "src/parser/type_script_static_expression_scope_index";
import { TypeScriptStaticExpressionValues } from "src/parser/type_script_static_expression_values";
import { TypeScriptObjectAliasDeclarationIndex } from "src/parser/typescript-aliases/type_script_object_alias_declaration_index";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { StaticExpressionScopeScenario } from "tests/parser/typescript-aliases/static-expression-scope-scenario";
import ts from "typescript";

describe("static expression scope cache", () => {
	test("returns the correct binding value for repeated scope lookups", () => {
		const source = ts.createSourceFile(
			"scope.ts",
			'const project_key = "project"; function read_value() { const local_key = "local"; return payload[project_key]; }',
			ts.ScriptTarget.Latest,
			true,
		);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const scenario = new StaticExpressionScopeScenario(source);
		const expression = scenario.return_expression("read_value");
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies());
		const expression_names = new TypeScriptExpressionNames();
		const expression_aliases = new TypeScriptExpressionAliases(
			"",
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		const operations = new TypeScriptStaticExpressionOperations(expression_names, ast_adapters.expressions);
		const values = new TypeScriptStaticExpressionValues(
			operations,
			new TypeScriptStaticExpressionScopeIndex(ast_adapters.typescript),
			expression_names,
			expression_aliases,
			declaration_index,
		);
		const first = values.values(expression);
		const second = values.values(expression);

		expect([first.get("local_key"), second.get("local_key")]).toEqual(["local", "local"]);
	});

	test("keeps completed results isolated between sibling scopes", () => {
		const source = ts.createSourceFile(
			"sibling-scopes.ts",
			'function first() { const key = "first"; return key; } function second() { const key = "second"; return key; }',
			ts.ScriptTarget.Latest,
			true,
		);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const scenario = new StaticExpressionScopeScenario(source);
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies());
		const expression_names = new TypeScriptExpressionNames();
		const expression_aliases = new TypeScriptExpressionAliases(
			"",
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		const operations = new TypeScriptStaticExpressionOperations(expression_names, ast_adapters.expressions);
		const values = new TypeScriptStaticExpressionValues(
			operations,
			new TypeScriptStaticExpressionScopeIndex(ast_adapters.typescript),
			expression_names,
			expression_aliases,
			declaration_index,
		);
		expect([scenario.return_value(values, "first"), scenario.return_value(values, "second")]).toEqual([
			"first",
			"second",
		]);
	});
});
