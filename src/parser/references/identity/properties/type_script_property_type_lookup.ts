import type { SourceFileResolverContract } from "src/core/project-source/types";
import { TypeScriptReferenceType } from "src/parser/analysis/module-resolution/type_script_reference_type";
import type { TypeScriptPropertyTypeLookupInput } from "src/parser/references/identity/properties/types";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _declaration member lookup_, _property type resolution_. **/
export class TypeScriptPropertyTypeLookup {
	private readonly _source_files: SourceFileResolverContract;
	private readonly _declaration_name: string;
	private readonly _property_name: string;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _named: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _types: TypeScriptAstTypeNodeAdapterProtocol;

	/** Responsibilities: _named declaration classification_. **/
	private is_owner_declaration(declaration: ts.Statement): boolean {
		if (this._callables.is_class_declaration(declaration)) {
			const name = declaration.name;
			return name !== undefined && name.text === this._declaration_name;
		}
		if (this._named.is_interface_declaration(declaration)) {
			return declaration.name.text === this._declaration_name;
		}
		if (this._named.is_type_alias(declaration)) {
			return declaration.name.text === this._declaration_name;
		}
		return false;
	}

	/** Responsibilities: _declaration member extraction_. **/
	private declaration_members(declaration: ts.Statement): readonly ts.Node[] {
		if (this._callables.is_class_declaration(declaration)) {
			return declaration.members;
		}
		if (this._named.is_interface_declaration(declaration)) {
			return declaration.members;
		}
		if (!this._named.is_type_alias(declaration)) {
			return [];
		}
		if (this._types.is_type_literal(declaration.type)) {
			return declaration.type.members;
		}
		return [];
	}

	/** Responsibilities: _property type lookup initialization_. **/
	public constructor(options: TypeScriptPropertyTypeLookupInput) {
		this._source_files = options.source_files;
		this._declaration_name = options.declaration_name;
		this._property_name = options.property_name;
		this._callables = options.callables;
		this._members = options.members;
		this._named = options.named;
		this._types = options.types;
	}

	/** Responsibilities: _member type lookup_. **/
	public member_type_name(member: ts.Node): string {
		if (!this._members.is_property_signature(member) && !this._members.is_property_declaration(member)) {
			return "";
		}
		if (member.name === undefined || member.name.kind !== ts.SyntaxKind.Identifier) {
			return "";
		}
		if (member.name.text !== this._property_name || member.type === undefined) {
			return "";
		}
		const reference_type = new TypeScriptReferenceType(member.type, this._types);
		return reference_type.return_owner();
	}

	/** Responsibilities: _property type resolution_. **/
	public type_name(owner_file: string): string {
		if (!this._source_files.contains_source_file(owner_file)) {
			return "";
		}
		const source = this._source_files.source_file(owner_file);
		for (const declaration of source.statements) {
			if (!this.is_owner_declaration(declaration)) {
				continue;
			}
			for (const member of this.declaration_members(declaration)) {
				const type_name = this.member_type_name(member);
				if (type_name) {
					return type_name;
				}
			}
		}
		return "";
	}
}
