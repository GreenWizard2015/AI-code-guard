import assert from "node:assert/strict";
import { describe, expect, test } from "@jest/globals";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptStaticExpressionOperations } from "src/parser/type_script_static_expression_operations";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import ts from "typescript";

describe("static expression conditional resolution", () => {
	test("resolves equal literal branches with unrelated bindings present", () => {
		const source = ts.createSourceFile(
			"branch.ts",
			'const field_key = flag ? "field" : "field";',
			ts.ScriptTarget.Latest,
			true,
		);
		const variable_statement = source.statements.find(ts.isVariableStatement);
		assert.ok(variable_statement);
		const declaration = variable_statement.declarationList.declarations[0];
		assert.ok(declaration);
		const initializer = declaration.initializer;
		assert.ok(initializer);
		const values = new Map(Array.from({ length: 1000 }, (_, index) => [`unrelated_${index}`, "value"]));
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const operations = new TypeScriptStaticExpressionOperations(
			new TypeScriptExpressionNames(),
			ast_adapters.expressions,
		);

		const resolved = operations.append(values, "field_key", initializer);

		expect({ resolved, value: values.get("field_key") }).toEqual({
			resolved: true,
			value: "field",
		});
	});

	test("does not resolve unequal literal branches", () => {
		const source = ts.createSourceFile(
			"branch.ts",
			'const key = flag ? "left" : "right";',
			ts.ScriptTarget.Latest,
			true,
		);
		const variable_statement = source.statements.find(ts.isVariableStatement);
		assert.ok(variable_statement);
		const declaration = variable_statement.declarationList.declarations[0];
		assert.ok(declaration);
		const initializer = declaration.initializer;
		assert.ok(initializer);
		const values = new Map<string, string>();
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const operations = new TypeScriptStaticExpressionOperations(
			new TypeScriptExpressionNames(),
			ast_adapters.expressions,
		);
		const resolved = operations.append(values, "key", initializer);

		expect({ resolved, value: values.get("key") }).toEqual({ resolved: false, value: undefined });
	});

	test("stores resolved expressions only after evaluating the complete value", () => {
		const first_initializer = ts.factory.createStringLiteral("source");
		const second_initializer = ts.factory.createBinaryExpression(
			ts.factory.createIdentifier("source_value"),
			ts.SyntaxKind.CommaToken,
			ts.factory.createStringLiteral("final"),
		);
		const values = new Map<string, string>();
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const operations = new TypeScriptStaticExpressionOperations(
			new TypeScriptExpressionNames(),
			ast_adapters.expressions,
		);
		const first_resolved = operations.append(values, "source_value", first_initializer);
		const second_resolved = operations.append(values, "copied_value", second_initializer);

		expect({ first_resolved, second_resolved, values: [...values] }).toEqual({
			first_resolved: true,
			second_resolved: true,
			values: [
				["source_value", "source"],
				["copied_value", "final"],
			],
		});
	});
});
