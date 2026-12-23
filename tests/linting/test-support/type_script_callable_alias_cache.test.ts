import { describe, expect, test } from "@jest/globals";
import { ExternalImportedTypes } from "src/linting/test-support/external_imported_types";
import { FakeObject } from "src/linting/test-support/fake_object";
import { ModuleLevelObject } from "src/linting/test-support/module_level_object";
import { TypeScriptCallableAliases } from "src/linting/test-support/type_script_callable_aliases";
import { TypeScriptObjectCallableAliases } from "src/linting/test-support/type_script_object_callable_aliases";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptStaticExpressionOperations } from "src/parser/type_script_static_expression_operations";
import { TypeScriptStaticExpressionScopeIndex } from "src/parser/type_script_static_expression_scope_index";
import { TypeScriptStaticExpressionValues } from "src/parser/type_script_static_expression_values";
import { TypeScriptStaticKeyAliases } from "src/parser/type_script_static_key_aliases";
import { TypeScriptObjectAliasDeclarationIndex } from "src/parser/typescript-aliases/type_script_object_alias_declaration_index";
import { ObjectCallableAliases } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/object_callable_aliases";
import { ObjectDestructuredAliases } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/object_destructured_aliases";
import { TypeScriptCallableTypeProperties } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/type_script_callable_type_properties";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { FakeObjectTestFixture } from "tests/linting/test-support/fake_object_test_fixture";
import ts from "typescript";

describe("TypeScript callable alias scope caches", () => {
	test("treats every src import as project-owned regardless of directory name", () => {
		const fixture = new FakeObjectTestFixture();
		const ast_adapters = fixture.ast_adapters();
		const source_file = ts.createSourceFile(
			"external-source-import.ts",
			'import { ProjectType } from "src/external/project-type"; import { VendorType } from "vendor/types";',
			ts.ScriptTarget.Latest,
			true,
		);
		const external_types = new ExternalImportedTypes({
			expressions: ast_adapters.expressions,
			module_bindings: ast_adapters.module_analysis.module_bindings,
			type_nodes: ast_adapters.module_analysis.type_nodes,
		});

		expect({
			project_import: external_types.imports_external_name(source_file, "ProjectType"),
			vendor_import: external_types.imports_external_name(source_file, "VendorType"),
		}).toEqual({ project_import: false, vendor_import: true });
	});

	test("collects each callable scope once", () => {
		const declaration_index_adapter_factory = new TypeScriptAstAdapters();
		const fixture = new FakeObjectTestFixture();
		const ast_adapters = fixture.ast_adapters();
		const source_file = ts.createSourceFile(
			"callable-alias-cache.ts",
			"const first = () => {}; const second = first;",
			ts.ScriptTarget.Latest,
			true,
		);
		const aliases = new TypeScriptCallableAliases(
			new TypeScriptExpressionAliases(
				"",
				new TypeScriptObjectAliasDeclarationIndex(declaration_index_adapter_factory.dependencies()),
				new TypeScriptExpressionNames(),
				ast_adapters.expressions,
			),
			ast_adapters,
		);
		const first_result = aliases.names(source_file);
		const second_result = aliases.names(source_file);

		expect(second_result).toBe(first_result);
	});

	test("collects callable alias chains and destructured array aliases", () => {
		const declaration_index_adapter_factory = new TypeScriptAstAdapters();
		const fixture = new FakeObjectTestFixture();
		const ast_adapters = fixture.ast_adapters();
		const source_file = ts.createSourceFile(
			"callable-aliases.ts",
			"function original() {} const first = () => {}; const second = first; const [execute] = [second];",
			ts.ScriptTarget.Latest,
			true,
		);
		const aliases = new TypeScriptCallableAliases(
			new TypeScriptExpressionAliases(
				"",
				new TypeScriptObjectAliasDeclarationIndex(declaration_index_adapter_factory.dependencies()),
				new TypeScriptExpressionNames(),
				ast_adapters.expressions,
			),
			ast_adapters,
		);

		expect({
			original: aliases.contains(ts.factory.createIdentifier("original"), source_file),
			first: aliases.contains(ts.factory.createIdentifier("first"), source_file),
			second: aliases.contains(ts.factory.createIdentifier("second"), source_file),
			execute: aliases.contains(ts.factory.createIdentifier("execute"), source_file),
			unknown: aliases.contains(ts.factory.createIdentifier("unknown"), source_file),
		}).toEqual({ original: true, first: true, second: true, execute: true, unknown: false });
	});

	test("collects each typed object scope once", () => {
		const declaration_index_adapter_factory = new TypeScriptAstAdapters();
		const fixture = new FakeObjectTestFixture();
		const ast_adapters = fixture.ast_adapters();
		const source_file = ts.createSourceFile(
			"object-alias-cache.ts",
			"interface Contract { run(): void; } const value: Contract = { run() {} };",
			ts.ScriptTarget.Latest,
			true,
		);
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(
			declaration_index_adapter_factory.dependencies(),
		);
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
		const static_key_aliases = new TypeScriptStaticKeyAliases({
			declaration_index,
			expression_names,
			expression_aliases,
			static_expression_values,
			object_literals: ast_adapters.compiler.factories,
			expression_adapters: ast_adapters.expressions,
		});
		const aliases = new TypeScriptObjectCallableAliases(
			new TypeScriptCallableTypeProperties(expression_names, static_key_aliases, ast_adapters.typescript),
			expression_aliases,
			{
				declarations: ast_adapters.declarations,
				expressions: ast_adapters.expressions,
				type_nodes: ast_adapters.module_analysis.type_nodes,
			},
		);
		const first_result = aliases.names(source_file);
		const second_result = aliases.names(source_file);

		expect(second_result).toBe(first_result);
	});

	test("collects destructured methods from a typed instance", () => {
		const declaration_index_adapter_factory = new TypeScriptAstAdapters();
		const fixture = new FakeObjectTestFixture();
		const ast_adapters = fixture.ast_adapters();
		const source_file = ts.createSourceFile(
			"typed-object-alias.ts",
			"class Service { run() {} } const { run: execute } = new Service(); execute();",
			ts.ScriptTarget.Latest,
			true,
		);
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(
			declaration_index_adapter_factory.dependencies(),
		);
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
		const static_key_aliases = new TypeScriptStaticKeyAliases({
			declaration_index,
			expression_names,
			expression_aliases,
			static_expression_values,
			object_literals: ast_adapters.compiler.factories,
			expression_adapters: ast_adapters.expressions,
		});
		const aliases = new TypeScriptObjectCallableAliases(
			new TypeScriptCallableTypeProperties(expression_names, static_key_aliases, ast_adapters.typescript),
			expression_aliases,
			{
				declarations: ast_adapters.declarations,
				expressions: ast_adapters.expressions,
				type_nodes: ast_adapters.module_analysis.type_nodes,
			},
		);
		const result = aliases.names(source_file);

		expect(result.has("execute")).toBe(true);
	});

	test("collects each callable object alias scope once", () => {
		const source_file = ts.createSourceFile(
			"callable-object-alias-cache.ts",
			"const { run: operation } = { run: () => {} }; const { service: alias } = { service: { run: () => {} } };",
			ts.ScriptTarget.Latest,
			true,
		);
		const classifier_fixture = new FakeObjectTestFixture();
		const classifier = classifier_fixture.classifier();
		const aliases = new ObjectCallableAliases(
			classifier,
			new TypeScriptExpressionNames(),
			classifier_fixture.ast_adapters(),
		);
		const first_result = aliases.names(source_file);
		const second_result = aliases.names(source_file);

		expect({ same_result: second_result === first_result, includes_alias: first_result.has("operation") }).toEqual({
			same_result: true,
			includes_alias: true,
		});
	});

	test("keeps callable binding aliases isolated in the first lexical scope", () => {
		const source_file = ts.createSourceFile(
			"callable-object-scopes.ts",
			"function first() { const { run: first_run } = { run: () => {} }; } function second() { const { run: second_run } = { run: () => {} }; }",
			ts.ScriptTarget.Latest,
			true,
		);
		const scopes = source_file.statements.filter(ts.isFunctionDeclaration);
		const first_scope = scopes.find((scope) => {
			if (scope.name === undefined) {
				return false;
			}
			return scope.name.text === "first";
		});
		const classifier_fixture = new FakeObjectTestFixture();
		const fake_object = classifier_fixture.classifier();
		const aliases = new ObjectCallableAliases(
			fake_object,
			new TypeScriptExpressionNames(),
			classifier_fixture.ast_adapters(),
		);
		const first_aliases = aliases.names(first_scope ?? source_file);
		expect({
			scope_found: first_scope !== undefined,
			scope_count: scopes.length,
			includes_first_scope_alias: first_aliases.has("first_run"),
			excludes_second_scope_alias: first_aliases.has("second_run"),
		}).toEqual({
			scope_found: true,
			scope_count: 2,
			includes_first_scope_alias: true,
			excludes_second_scope_alias: false,
		});
	});

	test("keeps callable binding aliases isolated in the second lexical scope", () => {
		const source_file = ts.createSourceFile(
			"callable-object-scopes.ts",
			"function first() { const { run: first_run } = { run: () => {} }; } function second() { const { run: second_run } = { run: () => {} }; }",
			ts.ScriptTarget.Latest,
			true,
		);
		const scopes = source_file.statements.filter(ts.isFunctionDeclaration);
		const second_scope = scopes.find((scope) => {
			if (scope.name === undefined) {
				return false;
			}
			return scope.name.text === "second";
		});
		const classifier_fixture = new FakeObjectTestFixture();
		const fake_object = classifier_fixture.classifier();
		const aliases = new ObjectCallableAliases(
			fake_object,
			new TypeScriptExpressionNames(),
			classifier_fixture.ast_adapters(),
		);
		const second_aliases = aliases.names(second_scope ?? source_file);
		expect({
			scope_found: second_scope !== undefined,
			scope_count: scopes.length,
			includes_second_scope_alias: second_aliases.has("second_run"),
			excludes_first_scope_alias: second_aliases.has("first_run"),
		}).toEqual({
			scope_found: true,
			scope_count: 2,
			includes_second_scope_alias: true,
			excludes_first_scope_alias: false,
		});
	});

	test("collects each destructured object alias scope once", () => {
		const declaration_index_adapter_factory = new TypeScriptAstAdapters();
		const fixture = new FakeObjectTestFixture();
		const ast_adapters = fixture.ast_adapters();
		const source_file = ts.createSourceFile(
			"destructured-object-alias-cache.ts",
			"const { run: operation } = { run: () => {} }; const { service: alias } = { service: { run: () => {} } };",
			ts.ScriptTarget.Latest,
			true,
		);
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(
			declaration_index_adapter_factory.dependencies(),
		);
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
		const static_key_aliases = new TypeScriptStaticKeyAliases({
			declaration_index,
			expression_names,
			expression_aliases,
			static_expression_values,
			object_literals: ast_adapters.compiler.factories,
			expression_adapters: ast_adapters.expressions,
		});
		const fake_object = new FakeObject({
			external_contract_types: new ExternalImportedTypes({
				expressions: ast_adapters.expressions,
				module_bindings: ast_adapters.module_analysis.module_bindings,
				type_nodes: ast_adapters.module_analysis.type_nodes,
			}),
			callable_aliases: new TypeScriptCallableAliases(expression_aliases, ast_adapters),
			expression_aliases,
			object_aliases: new TypeScriptObjectCallableAliases(
				new TypeScriptCallableTypeProperties(expression_names, static_key_aliases, ast_adapters.typescript),
				expression_aliases,
				{
					declarations: ast_adapters.declarations,
					expressions: ast_adapters.expressions,
					type_nodes: ast_adapters.module_analysis.type_nodes,
				},
			),
			module_contract_object: new ModuleLevelObject({
				declarations: { members: ast_adapters.declarations.members },
				expressions: { shape: ast_adapters.expressions.shape },
				module_bindings: ast_adapters.module_analysis.module_bindings,
				type_nodes: ast_adapters.module_analysis.type_nodes,
			}),
			ast_adapters: {
				compiler_semantics: ast_adapters.compiler.compiler_semantics,
				traversal: ast_adapters.compiler.traversal,
				control_statements: ast_adapters.statements.control,
				declarations: ast_adapters.declarations,
				expression_wrappers: ast_adapters.expressions.wrappers,
				expressions: { shape: ast_adapters.expressions.shape },
			},
		});
		const aliases = new ObjectDestructuredAliases(
			fake_object,
			expression_names,
			declaration_index,
			ast_adapters.expressions,
			ast_adapters,
		);
		const first_result = aliases.names(source_file);
		const second_result = aliases.names(source_file);

		expect({ same_result: second_result === first_result, includes_alias: first_result.has("alias") }).toEqual({
			same_result: true,
			includes_alias: true,
		});
	});
});
