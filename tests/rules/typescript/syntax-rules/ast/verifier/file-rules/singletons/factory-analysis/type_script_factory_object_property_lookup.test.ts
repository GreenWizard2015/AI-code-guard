import { describe, expect, test } from "@jest/globals";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { TypeScriptFactoryObjectPropertyLookup } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/factory-analysis/type_script_factory_object_property_lookup";
import ts from "typescript";

describe("factory object property lookup", () => {
	test("resolves a property source through an object spread alias", () => {
		const base = ts.factory.createObjectLiteralExpression([
			ts.factory.createPropertyAssignment("create", ts.factory.createIdentifier("provider")),
		]);
		const current = ts.factory.createObjectLiteralExpression([
			ts.factory.createSpreadAssignment(ts.factory.createIdentifier("base")),
		]);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const lookup = new TypeScriptFactoryObjectPropertyLookup({
			initializer: current,
			property_name: "create",
			object_sources: new Map([["base", base]]),
			expression_names: new TypeScriptExpressionNames(),
			collected_expressions: new Map(),
			ast_adapters,
		});

		expect(lookup.source()).toBe("provider");
	});

	test("returns a function expression for the requested property", () => {
		const callable = ts.factory.createArrowFunction(
			undefined,
			undefined,
			[],
			undefined,
			ts.factory.createToken(ts.SyntaxKind.EqualsGreaterThanToken),
			ts.factory.createIdentifier("value"),
		);
		const initializer = ts.factory.createObjectLiteralExpression([
			ts.factory.createPropertyAssignment("create", callable),
		]);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const lookup = new TypeScriptFactoryObjectPropertyLookup({
			initializer,
			property_name: "create",
			object_sources: new Map(),
			expression_names: new TypeScriptExpressionNames(),
			collected_expressions: new Map(),
			ast_adapters,
		});
		const expressions = lookup.expressions();
		const expression_list = Array.from(expressions.values());
		expect(expression_list.map((expression) => expression.kind)).toEqual([ts.SyntaxKind.ArrowFunction]);
	});
});
