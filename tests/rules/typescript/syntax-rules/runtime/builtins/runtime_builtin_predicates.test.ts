import { describe, expect, test } from "@jest/globals";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptObjectAliasDeclarationIndex } from "src/parser/typescript-aliases/type_script_object_alias_declaration_index";
import { RuntimeBuiltinPredicates } from "src/rules/typescript/syntax-rules/runtime/builtins/runtime_builtin_predicates";
import type { RuntimeBuiltinPredicatesOptions } from "src/rules/typescript/syntax-rules/runtime/builtins/types";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import type { TypeScriptProxyExpressionsContract } from "src/typescript_analysis_protocols";
import { RuntimeBuiltinPredicatesTestFixture } from "tests/rules/typescript/syntax-rules/runtime/builtins/runtime_builtin_predicates_test_fixture";

describe("runtime built-in predicates", () => {
	test("recognizes direct Reflect prototype mutation", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const proxy_expressions: TypeScriptProxyExpressionsContract = {
			property_chain: () => [],
			contains_property: (node, property) => node.getText().includes(property),
		};
		const alias_analysis = { target: (): boolean => false };
		const static_expression_values: StaticExpressionValuesContract = { value: () => "" };
		const predicate_options: RuntimeBuiltinPredicatesOptions = {
			declaration_index: new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies()),
			static_expression_values,
			proxy_expressions,
			alias_analysis,
			expression_names: new TypeScriptExpressionNames(),
			expression_adapters: ast_adapters.expressions,
		};
		const fixture = new RuntimeBuiltinPredicatesTestFixture(ast_adapters, predicate_options);
		const predicates = new RuntimeBuiltinPredicates(fixture.predicate_options());
		expect(fixture.recognizes(predicates, "Reflect.setPrototypeOf(value, Object.prototype);")).toBe(true);
	});

	test("recognizes a Reflect alias prototype mutation", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const proxy_expressions: TypeScriptProxyExpressionsContract = {
			property_chain: () => [],
			contains_property: (node, property) => node.getText().includes(property),
		};
		const alias_analysis = { target: (): boolean => false };
		const static_expression_values: StaticExpressionValuesContract = { value: () => "" };
		const predicate_options: RuntimeBuiltinPredicatesOptions = {
			declaration_index: new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies()),
			static_expression_values,
			proxy_expressions,
			alias_analysis,
			expression_names: new TypeScriptExpressionNames(),
			expression_adapters: ast_adapters.expressions,
		};
		const fixture = new RuntimeBuiltinPredicatesTestFixture(ast_adapters, predicate_options);
		const predicates = new RuntimeBuiltinPredicates(fixture.predicate_options());
		expect(
			fixture.recognizes(predicates, "const runtime = Reflect; runtime.setPrototypeOf(value, Object.prototype);"),
		).toBe(true);
	});
});
