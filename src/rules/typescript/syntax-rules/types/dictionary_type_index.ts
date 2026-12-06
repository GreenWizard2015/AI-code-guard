import type { DictionaryAliasExpansion } from "src/rules/typescript/syntax-rules/types/types";
import type { DictionaryNameIndex, DictionaryTypeIndexContract } from "src/typescript_analysis_types";
import ts from "typescript";

/** Responsibilities: _dictionary type indexing_, _dictionary alias closure_. **/
export class DictionaryTypeIndex implements DictionaryTypeIndexContract {
	private readonly _names_by_source: DictionaryNameIndex;
	private readonly _aliases_by_source: WeakMap<ts.SourceFile, readonly ts.TypeAliasDeclaration[]>;

	/** Responsibilities: _dictionary type literal classification_. **/
	private dictionary_literal(type: ts.TypeNode): boolean {
		if (!ts.isTypeLiteralNode(type)) {
			return false;
		}
		return type.members.some((member) => ts.isMethodSignature(member) || ts.isCallSignatureDeclaration(member));
	}

	/** Responsibilities: _rightmost imported type name_. **/
	private rightmost_type_name(name: ts.EntityName): string {
		if (ts.isIdentifier(name)) {
			return name.text;
		}
		return name.right.text;
	}

	/** Responsibilities: _dictionary type reference resolution_. **/
	private type_reference_dictionary(type: ts.TypeReferenceNode, names: ReadonlySet<string>): boolean {
		const name = this.rightmost_type_name(type.typeName);
		if (names.has(name)) {
			return true;
		}
		if (type.typeArguments === undefined) {
			return false;
		}
		for (const argument of type.typeArguments) {
			if (this.contains_dictionary_type(argument, names)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _initial dictionary alias names_. **/
	private initial_dictionary_names(aliases: readonly ts.TypeAliasDeclaration[]): Set<string> {
		const names = new Set<string>();
		for (const alias of aliases) {
			if (this.dictionary_literal(alias.type)) {
				names.add(alias.name.text);
			}
		}
		return names;
	}

	/** Responsibilities: _dictionary alias dependency expansion_. **/
	private append_dictionary_aliases(expansion: DictionaryAliasExpansion): boolean {
		let changed = false;
		for (const alias of expansion.aliases) {
			if (expansion.names.has(alias.name.text)) {
				continue;
			}
			if (!this.contains_dictionary_type(alias.type, expansion.names)) {
				continue;
			}
			expansion.names.add(alias.name.text);
			changed = true;
		}
		return changed;
	}

	/** Responsibilities: _dictionary index state_. **/
	public constructor() {
		this._names_by_source = new WeakMap();
		this._aliases_by_source = new WeakMap();
	}

	/** Responsibilities: _type alias declaration lookup_. **/
	public type_aliases(
		alias_source: ts.SourceFile,
		declarations: readonly ts.TypeAliasDeclaration[],
	): readonly ts.TypeAliasDeclaration[] {
		const cached = this._aliases_by_source.get(alias_source);
		if (cached !== undefined) {
			return cached;
		}
		this._aliases_by_source.set(alias_source, declarations);
		return declarations;
	}

	/** Responsibilities: _nested dictionary type detection_. **/
	public contains_dictionary_type(type: ts.TypeNode, names: ReadonlySet<string>): boolean {
		if (this.dictionary_literal(type)) {
			return true;
		}
		if (ts.isTypeReferenceNode(type)) {
			return this.type_reference_dictionary(type, names);
		}
		if (ts.isArrayTypeNode(type)) {
			return this.contains_dictionary_type(type.elementType, names);
		}
		if (ts.isUnionTypeNode(type) || ts.isIntersectionTypeNode(type)) {
			return type.types.some((item) => this.contains_dictionary_type(item, names));
		}
		if (ts.isTypeOperatorNode(type) || ts.isParenthesizedTypeNode(type)) {
			return this.contains_dictionary_type(type.type, names);
		}
		return false;
	}

	/** Responsibilities: _per-file dictionary type index_. **/
	public dictionary_types(
		alias_source: ts.SourceFile,
		declarations: readonly ts.TypeAliasDeclaration[],
	): ReadonlySet<string> {
		const cached = this._names_by_source.get(alias_source);
		if (cached !== undefined) {
			return cached;
		}
		const aliases = this.type_aliases(alias_source, declarations);
		const names = this.initial_dictionary_names(aliases);
		let changed = true;
		while (changed) {
			changed = this.append_dictionary_aliases({ aliases, names });
		}
		this._names_by_source.set(alias_source, names);
		return names;
	}
}
