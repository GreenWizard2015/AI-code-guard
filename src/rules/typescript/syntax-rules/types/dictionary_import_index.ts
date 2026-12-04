import type { DictionaryNameIndex, DictionaryTypeIndexContract } from "src/rules/typescript/syntax-rules/types";
import type {
	ImportDeclarationCollection,
	ImportedAliasLookup,
	ImportedBindingCollection,
	ImportedDictionaryLookup,
} from "src/rules/typescript/syntax-rules/types/types";
import type { RuleContextContract } from "src/types";
import ts from "typescript";

/** Responsibilities: _dictionary imports_, _alias lookup_. **/
export class DictionaryImportIndex {
	private readonly _names_by_source: DictionaryNameIndex;
	private readonly _dictionary_types: DictionaryTypeIndexContract;

	/** Responsibilities: _imported dictionary classification_. **/
	private imported_dictionary(lookup: ImportedAliasLookup): boolean {
		const imported_name = this.imported_name(lookup.binding);
		const symbol = lookup.context.state().analysis.module_resolver.resolve({
			file: lookup.module_path,
			name: imported_name,
		});
		return this.local_dictionary_symbol(symbol.file, symbol.name, lookup.context);
	}

	/** Responsibilities: _local dictionary alias resolution_. **/
	private local_dictionary_symbol(file: string, name: string, context: RuleContextContract): boolean {
		const resolver = context.state().analysis.source_resolver;
		if (!resolver.contains_source_file(file)) {
			return false;
		}
		const declaration_file = resolver.source_file(file);
		const declaration = this._dictionary_types.type_aliases(declaration_file).find((alias) => alias.name.text === name);
		if (declaration === undefined) {
			return false;
		}
		return this._dictionary_types.contains_dictionary_type(
			declaration.type,
			this._dictionary_types.dictionary_types(declaration_file),
		);
	}

	/** Responsibilities: _imported alias name_. **/
	private imported_name(binding: ts.ImportSpecifier): string {
		const property_name = binding.propertyName;
		if (property_name !== undefined) {
			return property_name.text;
		}
		return binding.name.text;
	}

	/** Responsibilities: _imported alias registration_. **/
	private append_imported_bindings(collection: ImportedBindingCollection): void {
		for (const binding of collection.bindings.elements) {
			const dictionary_alias = this.imported_dictionary({
				binding,
				module_path: collection.module_path,
				context: collection.context,
			});
			if (dictionary_alias) {
				collection.imported_names.add(binding.name.text);
			}
		}
	}

	/** Responsibilities: _import module path resolution_. **/
	private import_module_path(
		source_file: ts.SourceFile,
		statement: ts.Statement,
		context: RuleContextContract,
	): string {
		if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) {
			return "";
		}
		return context.state().analysis.module_resolver.module_symbol(source_file.fileName, statement.moduleSpecifier.text);
	}

	/** Responsibilities: _dictionary import registration_. **/
	private append_resolved_bindings(collection: ImportDeclarationCollection, bindings: ts.NamedImports): void {
		const module_path = this.import_module_path(collection.source_file, collection.statement, collection.context);
		if (module_path.length === 0) {
			return;
		}
		const source_resolver = collection.context.state().analysis.source_resolver;
		if (!source_resolver.contains_source_file(module_path)) {
			return;
		}
		this.append_imported_bindings({
			imported_names: collection.imported_names,
			bindings,
			module_path,
			context: collection.context,
		});
	}

	/** Responsibilities: _dictionary import indexing_. **/
	public constructor(dictionary_types: DictionaryTypeIndexContract) {
		this._dictionary_types = dictionary_types;
		this._names_by_source = new WeakMap();
	}

	/** Responsibilities: _named import indexing_. **/
	public append_import_declaration(collection: ImportDeclarationCollection): void {
		const statement = collection.statement;
		if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) {
			return;
		}
		const import_clause = statement.importClause;
		if (import_clause === undefined) {
			return;
		}
		const named_bindings = import_clause.namedBindings;
		if (named_bindings === undefined || !ts.isNamedImports(named_bindings)) {
			return;
		}
		this.append_resolved_bindings(collection, named_bindings);
	}

	/** Responsibilities: _per-file imported dictionary types_. **/
	public imported_dictionary_types(query: ImportedDictionaryLookup): ReadonlySet<string> {
		const cached = this._names_by_source.get(query.source_file);
		if (cached !== undefined) {
			return cached;
		}
		const names = new Set<string>();
		for (const statement of query.source_file.statements) {
			this.append_import_declaration({
				imported_names: names,
				source_file: query.source_file,
				statement,
				context: query.context,
			});
		}
		this._names_by_source.set(query.source_file, names);
		return names;
	}
}
