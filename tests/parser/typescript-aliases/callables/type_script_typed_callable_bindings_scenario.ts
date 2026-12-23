import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptStaticExpressionOperations } from "src/parser/type_script_static_expression_operations";
import { TypeScriptStaticExpressionScopeIndex } from "src/parser/type_script_static_expression_scope_index";
import { TypeScriptStaticExpressionValues } from "src/parser/type_script_static_expression_values";
import { TypeScriptStaticKeyAliases } from "src/parser/type_script_static_key_aliases";
import { TypeScriptObjectAliasDeclarationIndex } from "src/parser/typescript-aliases/type_script_object_alias_declaration_index";
import { TypeScriptCallableTypeProperties } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/type_script_callable_type_properties";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import ts from "typescript";

/** Responsibilities: _source fixture parsing_, _callable binding dependency setup_. **/
export class TypeScriptTypedCallableBindingsScenario {
	/** Responsibilities: _source file parsing_. **/
	public source_file(file_name: string, source_text: string): ts.SourceFile {
		return ts.createSourceFile(file_name, source_text, ts.ScriptTarget.Latest, true);
	}

	/** Responsibilities: _declaration callable properties_. **/
	public declaration_callable_type_properties(): TypeScriptCallableTypeProperties {
		const ast_adapter = new TypeScriptAstAdapters();
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(ast_adapter.dependencies());
		const ast_adapters = ast_adapter.dependencies();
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
		return new TypeScriptCallableTypeProperties(expression_names, static_key_aliases, ast_adapters.typescript);
	}

	/** Responsibilities: _variable callable properties_. **/
	public variable_callable_type_properties(): TypeScriptCallableTypeProperties {
		const ast_adapter = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter.dependencies();
		return new TypeScriptCallableTypeProperties(
			new TypeScriptExpressionNames(),
			{
				value: () => "",
				object_property: () => "",
			},
			ast_adapters.typescript,
		);
	}

	/** Responsibilities: _variable declaration nodes_. **/
	public variable_declarations(source: ts.SourceFile): ts.VariableDeclaration[] {
		const variables: ts.VariableDeclaration[] = [];
		for (const statement of source.statements) {
			if (ts.isVariableStatement(statement)) {
				variables.push(...statement.declarationList.declarations);
			}
		}
		return variables;
	}
}
