import assert from "node:assert/strict";
import { describe, expect, test } from "@jest/globals";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptStaticObjectValues } from "src/parser/type_script_static_object_values";
import { TypeScriptStaticExpressionBindings } from "src/parser/typescript-aliases/callables/static-expression/type_script_static_expression_bindings";
import { TypeScriptObjectAliasDeclarationIndex } from "src/parser/typescript-aliases/type_script_object_alias_declaration_index";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { ObjectPropertyInventoryScenario } from "tests/parser/typescript-aliases/callables/object-property-inventory-scenario";
import ts from "typescript";

describe("static object destructuring index", () => {
	test("resolves multiple bindings from one object literal", () => {
		const scenario = new ObjectPropertyInventoryScenario();
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const [value, binding] = scenario.declarations();
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies());
		const expression_names = new TypeScriptExpressionNames();
		const expression_aliases = new TypeScriptExpressionAliases(
			"",
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		const bindings = new TypeScriptStaticExpressionBindings(
			(values, name, initializer) => {
				if (!ts.isStringLiteral(initializer)) {
					return false;
				}
				values.set(name, initializer.text);
				return true;
			},
			expression_names,
			expression_aliases,
			declaration_index,
			ast_adapters.expressions,
		);
		const resolved_values = new Map<string, string>();

		if (value !== undefined && binding !== undefined) {
			bindings.append(resolved_values, value);
			bindings.append(resolved_values, binding);
		}

		expect([...resolved_values.entries()]).toEqual([
			["first", "one"],
			["second", "two"],
		]);
	});

	test("keeps bindings unresolved when their source is absent", () => {
		const source = ts.createSourceFile("missing.ts", "const { missing } = absent;", ts.ScriptTarget.Latest, true);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const variable_statement = source.statements.find(ts.isVariableStatement);
		assert.ok(variable_statement);
		const declaration = variable_statement.declarationList.declarations[0];
		assert.ok(declaration);
		const values = new Map<string, string>();
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies());
		const expression_names = new TypeScriptExpressionNames();
		const expression_aliases = new TypeScriptExpressionAliases(
			"",
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		const bindings = new TypeScriptStaticExpressionBindings(
			(resolved, name, initializer) => {
				if (!ts.isStringLiteral(initializer)) {
					return false;
				}
				resolved.set(name, initializer.text);
				return true;
			},
			expression_names,
			expression_aliases,
			declaration_index,
			ast_adapters.expressions,
		);
		const changed = bindings.append(values, declaration);

		expect({ changed, values: [...values.entries()] }).toEqual({ changed: false, values: [] });
	});

	test("resolves a property inherited through an object spread", () => {
		const base = ts.factory.createObjectLiteralExpression([
			ts.factory.createPropertyAssignment("key", ts.factory.createStringLiteral("inherited")),
		]);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const value = ts.factory.createObjectLiteralExpression([
			ts.factory.createSpreadAssignment(ts.factory.createIdentifier("base")),
		]);
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies());
		const expression_names = new TypeScriptExpressionNames();
		const expression_aliases = new TypeScriptExpressionAliases(
			"",
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		const values = new TypeScriptStaticObjectValues(
			new Map(),
			new Map(),
			expression_names,
			expression_aliases,
			ast_adapters.expressions.shape,
		);
		values.append_object("base", base);
		const result = values.property_value(value, "key");

		expect(result).toBe("inherited");
	});

	test("resolves the last matching property after an object spread", () => {
		const base = ts.factory.createObjectLiteralExpression([
			ts.factory.createPropertyAssignment("key", ts.factory.createStringLiteral("old")),
		]);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const value = ts.factory.createObjectLiteralExpression([
			ts.factory.createSpreadAssignment(ts.factory.createIdentifier("base")),
			ts.factory.createPropertyAssignment("key", ts.factory.createStringLiteral("new")),
		]);
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies());
		const expression_names = new TypeScriptExpressionNames();
		const expression_aliases = new TypeScriptExpressionAliases(
			"",
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		const values = new TypeScriptStaticObjectValues(
			new Map(),
			new Map(),
			expression_names,
			expression_aliases,
			ast_adapters.expressions.shape,
		);
		values.append_object("base", base);

		expect(values.property_value(value, "key")).toBe("new");
	});
});
