import type {
	TypeScriptBindingAnalysisAdapterProtocol,
	TypeScriptCallableExpressionContract,
	TypeScriptConstIdentifierAliasContract,
	TypeScriptInitializedNamedVariableContract,
	TypeScriptNamedFunctionBodyContract,
	TypeScriptNamedPropertyDeclarationContract,
	TypeScriptNewIdentifierExpressionContract,
	TypeScriptSupportedPropertyNameContract,
	TypeScriptTypedBindingVisitorContract,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleMatchResultAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import { TypeScriptModuleMatchResult } from "src/parser/type_script_ast/type_script_module_match_result";
import ts from "typescript";

/** Responsibilities: _expression classification_, _call classification_, _binding alias classification_. **/
export class TypeScriptBindingAnalysisAdapter implements TypeScriptBindingAnalysisAdapterProtocol {

	/** Responsibilities: _binding analysis adapter composition_. **/
	public constructor() {
	}

	/** Responsibilities: _callable expression classification_. **/
	public callable_expression(expression: ts.Expression): TypeScriptModuleMatchResultAdapterProtocol<TypeScriptCallableExpressionContract> {
		if (!ts.isArrowFunction(expression) && !ts.isFunctionExpression(expression)) {
			return new TypeScriptModuleMatchResult<TypeScriptCallableExpressionContract>({ matched_values: new Map<boolean, TypeScriptCallableExpressionContract>() });
		}
		const callable_expression: TypeScriptCallableExpressionContract = {
			expression: () => expression,
			parameters: () => expression.parameters,
			body: () => expression.body,
		};
		return new TypeScriptModuleMatchResult<TypeScriptCallableExpressionContract>({ matched_values: new Map<boolean, TypeScriptCallableExpressionContract>([[true, callable_expression]]) });
	}

	/** Responsibilities: _collection literal classification_. **/
	public collection_literal(node: ts.Expression): boolean {
		return ts.isArrayLiteralExpression(node) || ts.isObjectLiteralExpression(node);
	}

	/** Responsibilities: _constant identifier alias classification_. **/
	public const_identifier_alias(declaration: ts.VariableDeclaration): TypeScriptModuleMatchResultAdapterProtocol<TypeScriptConstIdentifierAliasContract> {
		if ((declaration.parent.flags & ts.NodeFlags.Const) === 0 || declaration.initializer === undefined) {
			return new TypeScriptModuleMatchResult<TypeScriptConstIdentifierAliasContract>({ matched_values: new Map<boolean, TypeScriptConstIdentifierAliasContract>() });
		}
		if (!ts.isIdentifier(declaration.initializer)) {
			return new TypeScriptModuleMatchResult<TypeScriptConstIdentifierAliasContract>({ matched_values: new Map<boolean, TypeScriptConstIdentifierAliasContract>() });
		}
		const initializer = declaration.initializer;
		const identifier_alias: TypeScriptConstIdentifierAliasContract = {
			declaration: () => declaration,
			initializer: () => initializer,
		};
		return new TypeScriptModuleMatchResult<TypeScriptConstIdentifierAliasContract>({ matched_values: new Map<boolean, TypeScriptConstIdentifierAliasContract>([[true, identifier_alias]]) });
	}

	/** Responsibilities: _variable binding classification_. **/
	public initialized_named_variable(variable_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<TypeScriptInitializedNamedVariableContract> {
		if (!ts.isVariableDeclaration(variable_node)) {
			return new TypeScriptModuleMatchResult<TypeScriptInitializedNamedVariableContract>({ matched_values: new Map<boolean, TypeScriptInitializedNamedVariableContract>() });
		}
		if (!ts.isIdentifier(variable_node.name)) {
			return new TypeScriptModuleMatchResult<TypeScriptInitializedNamedVariableContract>({ matched_values: new Map<boolean, TypeScriptInitializedNamedVariableContract>() });
		}
		if (variable_node.initializer === undefined) {
			return new TypeScriptModuleMatchResult<TypeScriptInitializedNamedVariableContract>({ matched_values: new Map<boolean, TypeScriptInitializedNamedVariableContract>() });
		}
		const declaration = variable_node;
		const name = variable_node.name;
		const initializer = variable_node.initializer;
		const named_variable: TypeScriptInitializedNamedVariableContract = {
			declaration: () => declaration,
			name: () => name,
			initializer: () => initializer,
		};
		return new TypeScriptModuleMatchResult<TypeScriptInitializedNamedVariableContract>({ matched_values: new Map<boolean, TypeScriptInitializedNamedVariableContract>([[true, named_variable]]) });
	}

	/** Responsibilities: _named property classification_. **/
	public named_property(property_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<TypeScriptNamedPropertyDeclarationContract> {
		if (!ts.isPropertyDeclaration(property_node) || !ts.isIdentifier(property_node.name)) {
			return new TypeScriptModuleMatchResult<TypeScriptNamedPropertyDeclarationContract>({ matched_values: new Map<boolean, TypeScriptNamedPropertyDeclarationContract>() });
		}
		const declaration = property_node;
		const name = property_node.name;
		const named_property: TypeScriptNamedPropertyDeclarationContract = {
			declaration: () => declaration,
			name: () => name,
		};
		return new TypeScriptModuleMatchResult<TypeScriptNamedPropertyDeclarationContract>({ matched_values: new Map<boolean, TypeScriptNamedPropertyDeclarationContract>([[true, named_property]]) });
	}

	/** Responsibilities: _named function body classification_. **/
	public named_function_body(function_declaration_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<TypeScriptNamedFunctionBodyContract> {
		if (!ts.isFunctionDeclaration(function_declaration_node)) {
			return new TypeScriptModuleMatchResult<TypeScriptNamedFunctionBodyContract>({ matched_values: new Map<boolean, TypeScriptNamedFunctionBodyContract>() });
		}
		if (function_declaration_node.name === undefined) {
			return new TypeScriptModuleMatchResult<TypeScriptNamedFunctionBodyContract>({ matched_values: new Map<boolean, TypeScriptNamedFunctionBodyContract>() });
		}
		if (function_declaration_node.body === undefined) {
			return new TypeScriptModuleMatchResult<TypeScriptNamedFunctionBodyContract>({ matched_values: new Map<boolean, TypeScriptNamedFunctionBodyContract>() });
		}
		const declaration = function_declaration_node;
		const name = function_declaration_node.name;
		const body = function_declaration_node.body;
		const named_function_body: TypeScriptNamedFunctionBodyContract = {
			declaration: () => declaration,
			name: () => name,
			body: () => body,
		};
		return new TypeScriptModuleMatchResult<TypeScriptNamedFunctionBodyContract>({ matched_values: new Map<boolean, TypeScriptNamedFunctionBodyContract>([[true, named_function_body]]) });
	}

	/** Responsibilities: _new identifier expression classification_. **/
	public new_identifier_expression(node: ts.Expression): TypeScriptModuleMatchResultAdapterProtocol<TypeScriptNewIdentifierExpressionContract> {
		if (!ts.isNewExpression(node) || !ts.isIdentifier(node.expression)) {
			return new TypeScriptModuleMatchResult<TypeScriptNewIdentifierExpressionContract>({ matched_values: new Map<boolean, TypeScriptNewIdentifierExpressionContract>() });
		}
		const expression = node;
		const constructor_name = node.expression;
		const new_identifier_expression: TypeScriptNewIdentifierExpressionContract = {
			expression: () => expression,
			constructor_name: () => constructor_name,
		};
		return new TypeScriptModuleMatchResult<TypeScriptNewIdentifierExpressionContract>({ matched_values: new Map<boolean, TypeScriptNewIdentifierExpressionContract>([[true, new_identifier_expression]]) });
	}

	/** Responsibilities: _dynamic import call classification_. **/
	public optional_chain_access(expression: ts.Expression): boolean {
		if (ts.isPropertyAccessExpression(expression)) {
			return expression.questionDotToken !== undefined;
		}
		if (ts.isElementAccessExpression(expression)) {
			return expression.questionDotToken !== undefined;
		}
		return false;
	}

	/** Responsibilities: _supported property name classification_. **/
	public supported_property_name(property_name_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<TypeScriptSupportedPropertyNameContract> {
		if (!ts.isIdentifier(property_name_node) && !ts.isStringLiteral(property_name_node)) {
			return new TypeScriptModuleMatchResult<TypeScriptSupportedPropertyNameContract>({ matched_values: new Map<boolean, TypeScriptSupportedPropertyNameContract>() });
		}
		const name = property_name_node.text;
		const supported_property_name: TypeScriptSupportedPropertyNameContract = { text: () => name };
		return new TypeScriptModuleMatchResult<TypeScriptSupportedPropertyNameContract>({ matched_values: new Map<boolean, TypeScriptSupportedPropertyNameContract>([[true, supported_property_name]]) });
	}

	/** Responsibilities: _TypeScript binding analysis operation_. **/
	public dynamic_import_call(node: ts.CallExpression): boolean {
		return node.expression.kind === ts.SyntaxKind.ImportKeyword;
	}

	/** Responsibilities: _typed binding dispatch_. **/
	public typed_binding<T>(binding_node: ts.Node, visitor: TypeScriptTypedBindingVisitorContract<T>): T {
		if (ts.isPropertyDeclaration(binding_node) || ts.isPropertySignature(binding_node)) {
			if (binding_node.type === undefined) {
				return visitor.untyped();
			}
			return visitor.typed(binding_node.name, binding_node.type);
		}
		if (ts.isVariableDeclaration(binding_node) || ts.isParameter(binding_node)) {
			if (binding_node.type === undefined) {
				return visitor.untyped();
			}
			return visitor.typed(binding_node.name, binding_node.type);
		}
		return visitor.untyped();
	}

}
