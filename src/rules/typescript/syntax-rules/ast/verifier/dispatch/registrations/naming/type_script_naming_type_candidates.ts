import type { TypeScriptNamingTypeCandidatesContract } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { NamingCandidates } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _named type candidate extraction_, _type declaration classification_. **/
export class TypeScriptNamingTypeCandidates implements TypeScriptNamingTypeCandidatesContract {
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _named: TypeScriptAstNamedDeclarationAdapterProtocol;

	/** Responsibilities: _named type candidate construction_. **/
	private named_type_candidates(name: ts.Identifier, owner: ts.Node): NamingCandidates {
		const source_file = owner.getSourceFile();
		const line = source_file.getLineAndCharacterOfPosition(owner.getStart(source_file)).line;
		const text = name.getText(source_file);
		return { symbols: [{ name: text, line }], declarations: [{ name: text, line }] };
	}

	/** Responsibilities: _type candidate dependencies_. **/
	public constructor(
		callables: TypeScriptAstCallableDeclarationAdapterProtocol,
		named: TypeScriptAstNamedDeclarationAdapterProtocol,
	) {
		this._callables = callables;
		this._named = named;
	}

	/** Responsibilities: _named type candidate resolution_. **/
	public candidates_for(type_declaration: ts.Node): NamingCandidates {
		if (this._callables.is_class_like(type_declaration)) {
			if (type_declaration.name !== undefined) {
				return this.named_type_candidates(type_declaration.name, type_declaration);
			}
			return { symbols: [], declarations: [] };
		}
		if (this._named.is_interface_declaration(type_declaration)) {
			return this.named_type_candidates(type_declaration.name, type_declaration);
		}
		if (this._named.is_type_alias(type_declaration)) {
			return this.named_type_candidates(type_declaration.name, type_declaration);
		}
		if (this._named.is_enum_declaration(type_declaration)) {
			return this.named_type_candidates(type_declaration.name, type_declaration);
		}
		return { symbols: [], declarations: [] };
	}
}
