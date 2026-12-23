import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _local declarations_, _member declarations_. **/
export class TypeScriptAstMemberDeclarationAdapter implements TypeScriptAstMemberDeclarationAdapterProtocol {
	/** Responsibilities: _TypeScript array binding patterns_. **/
	public is_array_pattern(node: ts.Node): node is ts.ArrayBindingPattern {
		return ts.isArrayBindingPattern(node);
	}

	/** Responsibilities: _TypeScript binding elements_. **/
	public is_binding_element(node: ts.Node): node is ts.BindingElement {
		return ts.isBindingElement(node);
	}

	/** Responsibilities: _TypeScript method signatures_. **/
	public is_method_signature(node: ts.Node): node is ts.MethodSignature {
		return ts.isMethodSignature(node);
	}

	/** Responsibilities: _TypeScript enum members_. **/
	public is_enum_member(node: ts.Node): node is ts.EnumMember {
		return ts.isEnumMember(node);
	}

	/** Responsibilities: _TypeScript object binding patterns_. **/
	public is_object_pattern(node: ts.Node): node is ts.ObjectBindingPattern {
		return ts.isObjectBindingPattern(node);
	}

	/** Responsibilities: _TypeScript parameter declarations_. **/
	public is_parameter(node: ts.Node): node is ts.ParameterDeclaration {
		return ts.isParameter(node);
	}

	/** Responsibilities: _TypeScript property declarations_. **/
	public is_property_declaration(node: ts.Node): node is ts.PropertyDeclaration {
		return ts.isPropertyDeclaration(node);
	}

	/** Responsibilities: _TypeScript property signatures_. **/
	public is_property_signature(node: ts.Node): node is ts.PropertySignature {
		return ts.isPropertySignature(node);
	}

	/** Responsibilities: _TypeScript variable declarations_. **/
	public is_variable_declaration(node: ts.Node): node is ts.VariableDeclaration {
		return ts.isVariableDeclaration(node);
	}

	/** Responsibilities: _variable declaration kind_. **/
	public is_declaration_list(node: ts.Node): node is ts.VariableDeclarationList {
		return ts.isVariableDeclarationList(node);
	}

	/** Responsibilities: _TypeScript variable statements_. **/
	public is_variable_statement(node: ts.Node): node is ts.VariableStatement {
		return ts.isVariableStatement(node);
	}
}
