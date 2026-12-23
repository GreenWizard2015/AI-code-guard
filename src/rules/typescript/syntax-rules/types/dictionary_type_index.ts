import { DictionaryTypeQuery } from "src/rules/typescript/syntax-rules/types/dictionary_type_query";
import type { DictionaryAliasExpansion } from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { DictionaryNameIndex, DictionaryTypeIndexContract } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _dictionary type indexing_, _dictionary alias closure_. **/
export class DictionaryTypeIndex implements DictionaryTypeIndexContract {
	private readonly _names_by_source: DictionaryNameIndex;
	private readonly _aliases_by_source: WeakMap<ts.SourceFile, readonly ts.TypeAliasDeclaration[]>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _initial dictionary alias names_. **/
	private initial_dictionary_names(aliases: readonly ts.TypeAliasDeclaration[]): Set<string> {
		const names = new Set<string>();
		const query = new DictionaryTypeQuery(this._typescript, names);
		for (const alias of aliases) {
			if (query.dictionary_literal(alias.type)) {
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
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._names_by_source = new WeakMap();
		this._aliases_by_source = new WeakMap();
		this._typescript = typescript;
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
		const query = new DictionaryTypeQuery(this._typescript, names);
		return query.contains(type);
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
