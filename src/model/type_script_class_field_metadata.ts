import { PROTECTED_VISIBILITY } from "src/constants";
import { Syntax } from "src/parser/analysis/syntax";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstModifierAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { AstClassField, AstTypeKind, AstVisibility, FieldTypeData } from "src/types";
import type { TypeScriptClassFieldMetadataContract } from "src/typescript_analysis_protocols";
import ts from "typescript";

/** Responsibilities: _class property metadata_, _interface property metadata_. **/
export class TypeScriptClassFieldMetadata implements TypeScriptClassFieldMetadataContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _modifier_adapter: TypeScriptAstModifierAdapterProtocol;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
	private readonly _syntax: Syntax;

	/** Responsibilities: _property type classification_. **/
	private type_kind(node: ts.TypeNode): AstTypeKind {
		const type_kind = this._syntax.type_kind(node);
		if (type_kind !== undefined) {
			return type_kind;
		}
		return "basic";
	}

	/** Responsibilities: _property type details_. **/
	private field_type_data(type_node: ts.TypeNode): FieldTypeData {
		return {
			type: type_node.getText(this._source_file),
			type_kind: this.type_kind(type_node),
		};
	}

	/** Responsibilities: _modifier visibility resolution_. **/
	private field_visibility(modifiers: readonly ts.Modifier[]): AstVisibility {
		if (modifiers.some((modifier) => modifier.kind === ts.SyntaxKind.PrivateKeyword)) {
			return "private";
		}
		if (modifiers.some((modifier) => modifier.kind === ts.SyntaxKind.ProtectedKeyword)) {
			return PROTECTED_VISIBILITY;
		}
		return "public";
	}

	/** Responsibilities: _identifier field value_. **/
	private field_value_name(member: ts.PropertyDeclaration): string {
		if (member.initializer !== undefined && this._expression_shape.is_identifier(member.initializer)) {
			return member.initializer.text;
		}
		return "";
	}

	/** Responsibilities: _property field metadata_. **/
	private property_metadata(
		property_name: ts.PropertyName,
		start: number,
		type_data: FieldTypeData,
		modifiers: readonly ts.Modifier[],
	): AstClassField {
		return {
			line: this._source_file.getLineAndCharacterOfPosition(start).line + 1,
			name: property_name.getText(this._source_file),
			type: type_data.type,
			type_kind: type_data.type_kind,
			readonly: modifiers.some((modifier) => modifier.kind === ts.SyntaxKind.ReadonlyKeyword),
			value_name: "",
			class_variable: false,
			class_scope: false,
			visibility: "public",
		};
	}

	/** Responsibilities: _class property source metadata_. **/
	private class_property_details(property: ts.PropertyDeclaration): AstClassField {
		let type_data: FieldTypeData = { type: "", type_kind: "basic" };
		if (property.type !== undefined) {
			type_data = this.field_type_data(property.type);
		}
		return this.property_metadata(
			property.name,
			property.getStart(this._source_file),
			type_data,
			this._modifier_adapter.modifiers(property),
		);
	}

	/** Responsibilities: _interface property source metadata_. **/
	private interface_property_details(property: ts.PropertySignature): AstClassField {
		let type_data: FieldTypeData = { type: "", type_kind: "basic" };
		if (property.type !== undefined) {
			type_data = this.field_type_data(property.type);
		}
		return this.property_metadata(
			property.name,
			property.getStart(this._source_file),
			type_data,
			this._modifier_adapter.modifiers(property),
		);
	}

	/** Responsibilities: _class property field details_. **/
	private class_field_data(member: ts.PropertyDeclaration): AstClassField {
		const property = this.class_property_details(member);
		const modifiers = this._modifier_adapter.modifiers(member);
		return {
			...property,
			value_name: this.field_value_name(member),
			class_variable: modifiers.some((modifier) => modifier.kind === ts.SyntaxKind.StaticKeyword),
			class_scope: false,
			visibility: this.field_visibility(modifiers),
		};
	}

	/** Responsibilities: _class member field resolution_. **/
	private class_field(member: ts.ClassElement): AstClassField[] {
		if (!this._members.is_property_declaration(member)) {
			return [];
		}
		if (!this._expression_shape.is_identifier(member.name)) {
			return [];
		}
		return [this.class_field_data(member)];
	}

	/** Responsibilities: _interface member field resolution_. **/
	private interface_field(member: ts.TypeElement): AstClassField[] {
		if (!this._members.is_property_signature(member)) {
			return [];
		}
		if (member.name === undefined) {
			return [];
		}
		return [this.interface_property_details(member)];
	}

	/** Responsibilities: _AST adapter dependency setup_. **/
	public constructor(source_file: ts.SourceFile, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._source_file = source_file;
		this._members = ast_adapters.declarations.members;
		this._expression_shape = ast_adapters.expressions.shape;
		this._modifier_adapter = ast_adapters.compiler.modifiers;
		this._type_nodes = ast_adapters.module_analysis.type_nodes;
		this._syntax = new Syntax(this._type_nodes);
	}

	/** Responsibilities: _class property field collection_. **/
	public class_fields(node: ts.ClassLikeDeclaration): AstClassField[] {
		const fields: AstClassField[] = [];
		for (const member of node.members) {
			fields.push(...this.class_field(member));
		}
		return fields;
	}

	/** Responsibilities: _interface property field collection_. **/
	public interface_fields(node: ts.InterfaceDeclaration): AstClassField[] {
		const fields: AstClassField[] = [];
		for (const member of node.members) {
			fields.push(...this.interface_field(member));
		}
		return fields;
	}

	/** Responsibilities: _type literal property collection_. **/
	public type_alias_fields(node: ts.TypeAliasDeclaration): AstClassField[] {
		if (!this._type_nodes.is_type_literal(node.type)) {
			return [];
		}
		const fields: AstClassField[] = [];
		for (const member of node.type.members) {
			fields.push(...this.interface_field(member));
		}
		return fields;
	}
}
