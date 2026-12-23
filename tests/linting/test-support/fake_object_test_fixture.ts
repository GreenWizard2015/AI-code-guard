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
import { TypeScriptCallableTypeProperties } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/type_script_callable_type_properties";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _classifier dependency composition_, _classifier creation_. **/
export class FakeObjectTestFixture {
	/** Responsibilities: _AST adapter assembly_. **/
	public ast_adapters(): TypeScriptAstAdapterDependencies {
		const factory = new TypeScriptAstAdapters();
		return factory.dependencies();
	}

	/** Responsibilities: _classifier creation_. **/
	public classifier(): FakeObject {
		const declaration_index_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = this.ast_adapters();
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
		const static_values = new TypeScriptStaticExpressionValues(
			new TypeScriptStaticExpressionOperations(expression_names, ast_adapters.expressions),
			new TypeScriptStaticExpressionScopeIndex(ast_adapters.typescript),
			expression_names,
			expression_aliases,
			declaration_index,
		);
		const key_aliases = new TypeScriptStaticKeyAliases({
			declaration_index,
			expression_names,
			expression_aliases,
			static_expression_values: static_values,
			object_literals: ast_adapters.compiler.factories,
			expression_adapters: ast_adapters.expressions,
		});
		const callable_aliases = new TypeScriptCallableAliases(expression_aliases, ast_adapters);
		const object_aliases = new TypeScriptObjectCallableAliases(
			new TypeScriptCallableTypeProperties(expression_names, key_aliases, ast_adapters.typescript),
			expression_aliases,
			{
				declarations: ast_adapters.declarations,
				expressions: ast_adapters.expressions,
				type_nodes: ast_adapters.module_analysis.type_nodes,
			},
		);
		const external_type_adapters = {
			expressions: ast_adapters.expressions,
			module_bindings: ast_adapters.module_analysis.module_bindings,
			type_nodes: ast_adapters.module_analysis.type_nodes,
		};
		const module_object_adapters = {
			declarations: { members: ast_adapters.declarations.members },
			expressions: { shape: ast_adapters.expressions.shape },
			module_bindings: ast_adapters.module_analysis.module_bindings,
			type_nodes: ast_adapters.module_analysis.type_nodes,
		};
		return new FakeObject({
			external_contract_types: new ExternalImportedTypes(external_type_adapters),
			callable_aliases,
			expression_aliases,
			object_aliases,
			module_contract_object: new ModuleLevelObject(module_object_adapters),
			ast_adapters: {
				compiler_semantics: ast_adapters.compiler.compiler_semantics,
				traversal: ast_adapters.compiler.traversal,
				control_statements: ast_adapters.statements.control,
				declarations: ast_adapters.declarations,
				expression_wrappers: ast_adapters.expressions.wrappers,
				expressions: { shape: ast_adapters.expressions.shape },
			},
		});
	}
}
