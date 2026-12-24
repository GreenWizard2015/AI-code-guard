import type { ExecutableFunctionBodyStateAdapterProtocol } from "src/type_script_ast_executable_body_protocols";
import type ts from "typescript";

/** Responsibilities: _matched TypeScript type parameter handling_. **/
export type CallableTypeParameterMatched<TResult> = (declaration: ts.TypeParameterDeclaration) => TResult;

/** Responsibilities: _unmatched TypeScript type parameter handling_. **/
export type CallableTypeParameterUnmatched<TResult> = () => TResult;

/** Responsibilities: _callable declaration classification_. **/
export interface TypeScriptAstCallableDeclarationAdapterProtocol {
	is_arrow_function(node: ts.Node): node is ts.ArrowFunction;
	is_class_declaration(node: ts.Node): node is ts.ClassDeclaration;
	is_class_expression(node: ts.Node): node is ts.ClassExpression;
	is_class_like(node: ts.Node): node is ts.ClassLikeDeclaration;
	is_constructor_declaration(node: ts.Node): node is ts.ConstructorDeclaration;
	is_function_declaration(node: ts.Node): node is ts.FunctionDeclaration;
	is_function_expression(node: ts.Node): node is ts.FunctionExpression;
	is_function_like(node: ts.Node): node is ts.SignatureDeclaration;
	executable_function_like(node: ts.Node): ExecutableFunctionBodyStateAdapterProtocol;
	is_get_accessor(node: ts.Node): node is ts.GetAccessorDeclaration;
	is_method_declaration(node: ts.Node): node is ts.MethodDeclaration;
	is_set_accessor(node: ts.Node): node is ts.SetAccessorDeclaration;
}

/** Responsibilities: _member declaration classification_. **/
export interface TypeScriptAstMemberDeclarationAdapterProtocol {
	is_binding_element(node: ts.Node): node is ts.BindingElement;
	is_array_pattern(node: ts.Node): node is ts.ArrayBindingPattern;
	is_method_signature(node: ts.Node): node is ts.MethodSignature;
	is_enum_member(node: ts.Node): node is ts.EnumMember;
	is_object_pattern(node: ts.Node): node is ts.ObjectBindingPattern;
	is_parameter(node: ts.Node): node is ts.ParameterDeclaration;
	is_property_declaration(node: ts.Node): node is ts.PropertyDeclaration;
	is_property_signature(node: ts.Node): node is ts.PropertySignature;
	is_variable_declaration(node: ts.Node): node is ts.VariableDeclaration;
	is_declaration_list(node: ts.Node): node is ts.VariableDeclarationList;
	is_variable_statement(node: ts.Node): node is ts.VariableStatement;
}

/** Responsibilities: _TypeScript named declaration classification_. **/
export interface TypeScriptAstNamedDeclarationAdapterProtocol {
	is_enum_declaration(node: ts.Node): node is ts.EnumDeclaration;
	is_export_assignment(node: ts.Node): node is ts.ExportAssignment;
	is_export_declaration(node: ts.Node): node is ts.ExportDeclaration;
	is_interface_declaration(node: ts.Node): node is ts.InterfaceDeclaration;
	is_module_block(node: ts.Node): node is ts.ModuleBlock;
	is_module_declaration(node: ts.Node): node is ts.ModuleDeclaration;
	is_source_file(node: ts.Node): node is ts.SourceFile;
	is_type_alias(node: ts.Node): node is ts.TypeAliasDeclaration;
	type_parameter<TResult>(
		node: ts.Node,
		matched: CallableTypeParameterMatched<TResult>,
		unmatched: CallableTypeParameterUnmatched<TResult>,
	): TResult;
}
