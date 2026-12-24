import type { TypeScriptNamedNodeAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _TypeScript named syntax positions_, _binding names_, _property names_, _import bindings_. **/
export class TypeScriptNamedNodeAdapter implements TypeScriptNamedNodeAdapterProtocol {
	/** Responsibilities: _variable declaration names_. **/
	private variable_name(variable_declaration: ts.Node, variable_name: ts.Identifier): boolean {
		if (ts.isVariableDeclaration(variable_declaration)) {
			return variable_declaration.name === variable_name;
		}
		if (ts.isParameter(variable_declaration)) {
			return variable_declaration.name === variable_name;
		}
		if (ts.isFunctionDeclaration(variable_declaration)) {
			return variable_declaration.name === variable_name;
		}
		if (ts.isFunctionExpression(variable_declaration)) {
			return variable_declaration.name === variable_name;
		}
		return ts.isImportClause(variable_declaration) && variable_declaration.name === variable_name;
	}

	/** Responsibilities: _class member declaration names_. **/
	private class_member_name(class_member: ts.Node, member_name: ts.Identifier): boolean {
		if (ts.isClassDeclaration(class_member)) {
			return class_member.name === member_name;
		}
		if (ts.isMethodDeclaration(class_member)) {
			return class_member.name === member_name;
		}
		return ts.isPropertyDeclaration(class_member) && class_member.name === member_name;
	}

	/** Responsibilities: _signature member declaration names_. **/
	private signature_member_name(signature_member: ts.Node, signature_name: ts.Identifier): boolean {
		if (ts.isMethodSignature(signature_member)) {
			return signature_member.name === signature_name;
		}
		if (ts.isPropertySignature(signature_member)) {
			return signature_member.name === signature_name;
		}
		return ts.isEnumMember(signature_member) && signature_member.name === signature_name;
	}

	/** Responsibilities: _type declaration names_. **/
	private type_declaration_name(type_declaration: ts.Node, declared_type_name: ts.Identifier): boolean {
		if (ts.isEnumDeclaration(type_declaration)) {
			return type_declaration.name === declared_type_name;
		}
		if (ts.isInterfaceDeclaration(type_declaration)) {
			return type_declaration.name === declared_type_name;
		}
		if (ts.isTypeAliasDeclaration(type_declaration) || ts.isClassDeclaration(type_declaration)) {
			return type_declaration.name === declared_type_name;
		}
		return ts.isModuleDeclaration(type_declaration) && type_declaration.name === declared_type_name;
	}

	/** Responsibilities: _property access names_. **/
	private property_name(property_node: ts.Node, property_name: ts.Identifier): boolean {
		if (property_name.text === "const" && ts.isTypeReferenceNode(property_node)) {
			return property_node.typeName === property_name;
		}
		if (ts.isPropertyAccessExpression(property_node)) {
			return property_node.name === property_name;
		}
		if (ts.isQualifiedName(property_node)) {
			return property_node.right === property_name;
		}
		if (ts.isBindingElement(property_node)) {
			return property_node.propertyName === property_name;
		}
		if (ts.isMetaProperty(property_node)) {
			return property_node.name === property_name;
		}
		return ts.isPropertyAssignment(property_node) && property_node.name === property_name;
	}

	/** Responsibilities: _import specifier names_. **/
	private import_name(import_specifier: ts.Node, imported_name: ts.Identifier): boolean {
		if (ts.isImportSpecifier(import_specifier)) {
			return import_specifier.name === imported_name || import_specifier.propertyName === imported_name;
		}
		if (ts.isNamespaceImport(import_specifier) || ts.isImportEqualsDeclaration(import_specifier)) {
			return import_specifier.name === imported_name;
		}
		return false;
	}

	/** Responsibilities: _export alias names_. **/
	private export_name(export_specifier: ts.Node, exported_name: ts.Identifier): boolean {
		if (!ts.isExportSpecifier(export_specifier)) {
			return false;
		}
		return export_specifier.name === exported_name || export_specifier.propertyName === exported_name;
	}

	/** Responsibilities: _nonbinding identifier position classification_. **/
	public named_node_position(node: ts.Identifier): boolean {
		const parent = node.parent;
		if (this.property_name(parent, node)) {
			return true;
		}
		if (this.variable_name(parent, node)) {
			return true;
		}
		if (this.class_member_name(parent, node)) {
			return true;
		}
		if (this.signature_member_name(parent, node)) {
			return true;
		}
		if (this.type_declaration_name(parent, node)) {
			return true;
		}
		return this.import_name(parent, node) || this.export_name(parent, node);
	}

	/** Responsibilities: _declaration binding name classification_. **/
	public declaration_binding_name(node: ts.Identifier): boolean {
		const parent = node.parent;
		if (this.variable_name(parent, node)) {
			return true;
		}
		if (this.type_declaration_name(parent, node)) {
			return true;
		}
		if (ts.isTypeParameterDeclaration(parent) || ts.isBindingElement(parent)) {
			return parent.name === node;
		}
		return this.import_name(parent, node);
	}
}
