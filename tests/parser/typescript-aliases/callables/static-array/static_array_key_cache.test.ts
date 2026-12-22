import assert from "node:assert/strict";
import { describe, expect, test } from "@jest/globals";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptStaticArrayKeys } from "src/parser/typescript-aliases/callables/static-array/type_script_static_array_keys";
import { TypeScriptObjectAliasDeclarationIndex } from "src/parser/typescript-aliases/type_script_object_alias_declaration_index";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import ts from "typescript";

describe("static array declaration index reuse", () => {
	test("resolves values through an aliased Array factory", () => {
		
		const source_file = ts.createSourceFile(
			"array-index-cache.ts",
			'const ArrayFactory = Array; const items = ArrayFactory.of("kept");',
			ts.ScriptTarget.Latest,
			true,
		);
		const items_statement = source_file.statements.at(1);
		let query: ts.Expression = ts.factory.createIdentifier("missing");
		if (items_statement !== undefined && ts.isVariableStatement(items_statement)) {
			const declaration = items_statement.declarationList.declarations.at(0);
			if (declaration !== undefined && declaration.initializer !== undefined) {
				query = declaration.initializer;
			}
		}
		const ast_adapters = new TypeScriptAstAdapters();
		const dependencies = ast_adapters.dependencies();
		const keys = new TypeScriptStaticArrayKeys(
			new TypeScriptObjectAliasDeclarationIndex(ast_adapters.dependencies()),
			new TypeScriptExpressionNames(),
			dependencies.expressions,
		);
		const value = keys.value({ expression: query, source: source_file });

		expect(value).toBe("kept");
	});
	test("shares source declaration indexing across independent key resolvers", () => {
		
		const source_file = ts.createSourceFile(
			"array-index-cache.ts",
			'const ArrayFactory = Array; const items = ArrayFactory.of("kept");',
			ts.ScriptTarget.Latest,
			true,
		);
		const items_statement = source_file.statements.at(1);
		let query: ts.Expression = ts.factory.createIdentifier("missing");
		if (items_statement !== undefined && ts.isVariableStatement(items_statement)) {
			const declaration = items_statement.declarationList.declarations.at(0);
			if (declaration !== undefined && declaration.initializer !== undefined) {
				query = declaration.initializer;
			}
		}
		const ast_adapters = new TypeScriptAstAdapters();
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(ast_adapters.dependencies());
		
		const dependencies = ast_adapters.dependencies();
		const expressions = dependencies.expressions;
		const first = new TypeScriptStaticArrayKeys(declaration_index, new TypeScriptExpressionNames(), expressions);
		const second = new TypeScriptStaticArrayKeys(declaration_index, new TypeScriptExpressionNames(), expressions);

		expect([
			first.value({ expression: query, source: source_file }),
			second.value({ expression: query, source: source_file }),
		]).toEqual(["kept", "kept"]);
	});

	test("preserves direct and spread literal element order", () => {
		
		const source = ts.createSourceFile("literal-arrays.ts", "", ts.ScriptTarget.Latest, true);
		const direct = ts.factory.createArrayLiteralExpression([
			ts.factory.createStringLiteral("first"),
			ts.factory.createStringLiteral("last"),
		]);
		const spread = ts.factory.createArrayLiteralExpression([
			ts.factory.createStringLiteral("before"),
			ts.factory.createSpreadElement(
				ts.factory.createArrayLiteralExpression([ts.factory.createStringLiteral("middle")]),
			),
			ts.factory.createStringLiteral("after"),
		]);
		const ast_adapters = new TypeScriptAstAdapters();
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(ast_adapters.dependencies());
		
		const dependencies = ast_adapters.dependencies();
		const keys = new TypeScriptStaticArrayKeys(
			declaration_index,
			new TypeScriptExpressionNames(),
			dependencies.expressions,
		);
		const direct_values = keys.expressions({ expression: direct, source });
		const spread_values = keys.expressions({ expression: spread, source });
		const expected_spread_values = ["before", "middle", "after"];

		expect({
			direct: direct_values.map((expression) => ts.isStringLiteral(expression) && expression.text),
			spread: spread_values.map((expression) => ts.isStringLiteral(expression) && expression.text),
		}).toEqual({ direct: ["first", "last"], spread: expected_spread_values });
	});

	test("reuses the collected declarations for the same source scope", () => {
		const declaration_index_adapter_factory = new TypeScriptAstAdapters();
		const source_file = ts.createSourceFile(
			"array-index-cache.ts",
			'const ArrayFactory = Array; const items = ArrayFactory.of("kept");',
			ts.ScriptTarget.Latest,
			true,
		);
		const index = new TypeScriptObjectAliasDeclarationIndex(declaration_index_adapter_factory.dependencies());
		const first = index.declarations(source_file);
		const second = index.declarations(source_file);

		expect({ declaration_count: first.length, same_inventory: first === second }).toEqual({
			declaration_count: 2,
			same_inventory: true,
		});
	});

	test("reuses the immutable expression result for the same AST node", () => {
		
		const source_file = ts.createSourceFile(
			"array-index-cache.ts",
			'const ArrayFactory = Array; const items = ArrayFactory.of("kept");',
			ts.ScriptTarget.Latest,
			true,
		);
		const items_statement = source_file.statements.at(-1);
		assert.ok(items_statement && ts.isVariableStatement(items_statement));
		const declaration = items_statement.declarationList.declarations[0];
		assert.ok(declaration);
		const expression = declaration.initializer;
		assert.ok(expression);
		const ast_adapters = new TypeScriptAstAdapters();
		const keys = new TypeScriptStaticArrayKeys(
			new TypeScriptObjectAliasDeclarationIndex(ast_adapters.dependencies()),
			new TypeScriptExpressionNames(),
			ast_adapters.dependencies().expressions,
		);
		const first = keys.expressions({ expression: expression, source: source_file });
		const second = keys.expressions({ expression: expression, source: source_file });

		expect({
			same_result: second === first,
			values: first.map((value) => value.getText(source_file)),
			immutable: Object.isFrozen(first),
		}).toEqual({ same_result: true, values: ['"kept"'], immutable: true });
	});

	test("resolves forward array aliases through repeated declaration passes", () => {
		
		const forward_file = ts.createSourceFile(
			"forward-array-alias.ts",
			'const key_source = Array.from(last); const last = middle; const middle = ["forward"];',
			ts.ScriptTarget.Latest,
			true,
		);
		const first_statement = forward_file.statements[0];
		assert.ok(first_statement);
		assert.ok(ts.isVariableStatement(first_statement));
		const declaration = first_statement.declarationList.declarations[0];
		assert.ok(declaration);
		const initializer = declaration.initializer;
		assert.ok(initializer);
		const ast_adapters = new TypeScriptAstAdapters();
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(ast_adapters.dependencies());
		
		const dependencies = ast_adapters.dependencies();
		const keys = new TypeScriptStaticArrayKeys(
			declaration_index,
			new TypeScriptExpressionNames(),
			dependencies.expressions,
		);
		const value = keys.value({ expression: initializer, source: forward_file });

		expect(value).toBe("forward");
	});
});
