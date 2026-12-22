import { describe, expect, test } from "@jest/globals";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptFactoryObjectAliases } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/factory-analysis/type_script_factory_object_aliases";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import ts from "typescript";

describe("factory object aliases", () => {
	test("resolves a destructured binding source from a module object alias", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const source_file = ts.createSourceFile(
			"factory.ts",
			"const source = { local: provider };",
			ts.ScriptTarget.Latest,
			true,
		);
		const binding = ts.factory.createObjectBindingPattern([
			ts.factory.createBindingElement(
				undefined,
				ts.factory.createIdentifier("local"),
				ts.factory.createIdentifier("target"),
				undefined,
			),
		]);
		const declaration = ts.factory.createVariableDeclaration(
			binding,
			undefined,
			undefined,
			ts.factory.createIdentifier("source"),
		);
		const aliases = new TypeScriptFactoryObjectAliases(source_file, new TypeScriptExpressionNames(), ast_adapters);

		expect(aliases.source(declaration, "target")).toBe("provider");
	});

	test("collects callable expressions for destructured bindings and property access", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const source_file = ts.createSourceFile(
			"factory.ts",
			"const source = { local: () => value };",
			ts.ScriptTarget.Latest,
			true,
		);
		const binding = ts.factory.createObjectBindingPattern([
			ts.factory.createBindingElement(
				undefined,
				ts.factory.createIdentifier("local"),
				ts.factory.createIdentifier("target"),
				undefined,
			),
		]);
		const declaration = ts.factory.createVariableDeclaration(
			binding,
			undefined,
			undefined,
			ts.factory.createIdentifier("source"),
		);
		const aliases = new TypeScriptFactoryObjectAliases(source_file, new TypeScriptExpressionNames(), ast_adapters);
		const expressions = new Map<string, ts.FunctionLikeDeclarationBase>();
		aliases.append_expression(declaration, "target", expressions);
		const expression = ts.factory.createPropertyAccessExpression(ts.factory.createIdentifier("source"), "local");
		const bodies = aliases.property_bodies(expression);

		expect({
			alias_count: expressions.size,
			body_count: bodies.length,
			body_kinds: bodies.map((body) => body.kind),
		}).toEqual({
			alias_count: 1,
			body_count: 1,
			body_kinds: [ts.SyntaxKind.ArrowFunction],
		});
	});
});
