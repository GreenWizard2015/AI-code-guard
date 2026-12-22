import { describe, expect, test } from "@jest/globals";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptStaticExpressionOperations } from "src/parser/type_script_static_expression_operations";
import { TypeScriptStaticExpressionValues } from "src/parser/type_script_static_expression_values";
import { TypeScriptStaticKeyAliases } from "src/parser/type_script_static_key_aliases";
import { TypeScriptStaticKeyState } from "src/parser/typescript-aliases/callables/type_script_static_key_state";
import { TypeScriptObjectAliasDeclarationIndex } from "src/parser/typescript-aliases/type_script_object_alias_declaration_index";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { TypeScriptStaticExpressionScopeIndex } from "src/parser/type_script_static_expression_scope_index";
import ts from "typescript";

describe("TypeScript static key scope state", () => {
	test("collects object state in the current scope", () => {
		const source_text = "function run() { const result = Object.assign({}, source); }";
		const source_file = ts.createSourceFile("scope.ts", source_text, ts.ScriptTarget.Latest, true);
		const scope = source_file.statements.find(ts.isFunctionDeclaration) ?? source_file;
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies());
		const ast_adapters = ast_adapter_factory.dependencies();
		const expression_names = new TypeScriptExpressionNames();
		const expression_aliases = new TypeScriptExpressionAliases(
			"",
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		const static_expression_values = new TypeScriptStaticExpressionValues(
			new TypeScriptStaticExpressionOperations(expression_names, ast_adapters.expressions),
			new TypeScriptStaticExpressionScopeIndex(ast_adapters.typescript),
			expression_names,
			expression_aliases,
			declaration_index,
		);
		const state = new TypeScriptStaticKeyState({
			scope,
			declaration_index,
			expression_names,
			expression_aliases,
			static_expression_values,
			object_literals: ast_adapters.compiler.factories,
			expression_adapters: ast_adapters.expressions,
		});

		expect({ scope_found: ts.isFunctionDeclaration(scope), has_result: state.collect().objects.has("result") }).toEqual(
			{
				scope_found: true,
				has_result: true,
			},
		);
	});

	test("resolves an object property from the current scope", () => {
		const source_text =
			"function run() { const source = [{ token: 'current' }]; const result = Object.assign({}, ...source); }";
		const source_file = ts.createSourceFile("scope.ts", source_text, ts.ScriptTarget.Latest, true);
		const scope = source_file.statements.find(ts.isFunctionDeclaration) ?? source_file;
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies());

		const ast_adapters = ast_adapter_factory.dependencies();
		const expression_names = new TypeScriptExpressionNames();
		const expression_aliases = new TypeScriptExpressionAliases(
			"",
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		const static_expression_values = new TypeScriptStaticExpressionValues(
			new TypeScriptStaticExpressionOperations(expression_names, ast_adapters.expressions),
			new TypeScriptStaticExpressionScopeIndex(ast_adapters.typescript),
			expression_names,
			expression_aliases,
			declaration_index,
		);
		const aliases = new TypeScriptStaticKeyAliases({
			declaration_index,
			expression_names,
			expression_aliases,
			static_expression_values,
			object_literals: ast_adapters.compiler.factories,
			expression_adapters: ast_adapters.expressions,
		});
		const access = ts.factory.createPropertyAccessExpression(ts.factory.createIdentifier("result"), "token");

		expect({ scope_found: ts.isFunctionDeclaration(scope), value: aliases.object_property(access, scope) }).toEqual({
			scope_found: true,
			value: "current",
		});
	});

	test("does not reuse array sources between function scopes", () => {
		const source_text =
			"function first() { const source = [{ token: 'first' }]; const result = Object.assign({}, ...source); } function second() { const result = Object.assign({}, ...source); }";
		const source_file = ts.createSourceFile("scopes.ts", source_text, ts.ScriptTarget.Latest, true);
		const second_scope = source_file.statements[1] ?? source_file;
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies());

		const ast_adapters = ast_adapter_factory.dependencies();
		const expression_names = new TypeScriptExpressionNames();
		const expression_aliases = new TypeScriptExpressionAliases(
			"",
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		const static_expression_values = new TypeScriptStaticExpressionValues(
			new TypeScriptStaticExpressionOperations(expression_names, ast_adapters.expressions),
			new TypeScriptStaticExpressionScopeIndex(ast_adapters.typescript),
			expression_names,
			expression_aliases,
			declaration_index,
		);
		const aliases = new TypeScriptStaticKeyAliases({
			declaration_index,
			expression_names,
			expression_aliases,
			static_expression_values,
			object_literals: ast_adapters.compiler.factories,
			expression_adapters: ast_adapters.expressions,
		});
		const access = ts.factory.createPropertyAccessExpression(ts.factory.createIdentifier("result"), "token");
		const second_value = aliases.object_property(access, second_scope);

		expect({ scope_count: source_file.statements.length, second_value }).toEqual({ scope_count: 2, second_value: "" });
	});
});
