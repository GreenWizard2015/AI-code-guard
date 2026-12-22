import { TYPESCRIPT_LANGUAGE } from "src/constants";
import type { RuleContextContract, RuleScopeTraversalMap, TypeScriptRuleScopeContract } from "src/linting/types";
import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import type {
	ImportDeclarationCollection,
	ImportedAliasLookup,
	ImportedBindingCollection,
	ImportedDictionaryLookup,
} from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import type { DictionaryNameIndex, DictionaryTypeIndexContract } from "src/typescript_analysis_types";
import type { TypeScriptAstTraversalContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _dictionary imports_, _alias lookup_. **/
export class DictionaryImportIndex {
	private readonly _names_by_source: DictionaryNameIndex;
	private readonly _dictionary_types: DictionaryTypeIndexContract;
	private readonly _traversals_by_scope: RuleScopeTraversalMap;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _source traversal cache_. **/
	private traversal_for(
		source_file: ts.SourceFile,
		rule_scope: TypeScriptRuleScopeContract,
	): TypeScriptAstTraversalContract {
		let traversals = this._traversals_by_scope.get(rule_scope);
		if (traversals === undefined) {
			traversals = new WeakMap();
			for (const record of rule_scope.source_files(TYPESCRIPT_LANGUAGE)) {
				traversals.set(record.typescript_ast.source_file_node(), record.traversal);
			}
			this._traversals_by_scope.set(rule_scope, traversals);
		}
		const traversal = traversals.get(source_file);
		if (traversal !== undefined) {
			return traversal;
		}
		const fallback_traversal = new TypeScriptAstTraversal(source_file, this._typescript);
		traversals.set(source_file, fallback_traversal);
		return fallback_traversal;
	}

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
		const traversal = this.traversal_for(declaration_file, context.state().project.rule_scope);
		const declarations = traversal.declaration_lists().type_aliases;
		const declaration = this._dictionary_types
			.type_aliases(declaration_file, declarations)
			.find((alias) => alias.name.text === name);
		if (declaration === undefined) {
			return false;
		}
		return this._dictionary_types.contains_dictionary_type(
			declaration.type,
			this._dictionary_types.dictionary_types(declaration_file, declarations),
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
		module_resolver: TypeScriptModuleExportsContract,
	): string {
		return this._typescript.module_analysis.string_specifier_import(statement).visit(
			 (import_data) =>
				module_resolver.module_symbol(source_file.fileName, import_data.module_specifier().text),
			 () => "",
		);
	}

	/** Responsibilities: _dictionary import registration_. **/
	private append_resolved_bindings(collection: ImportDeclarationCollection, bindings: ts.NamedImports): void {
		const module_path = this.import_module_path(
			collection.source_file,
			collection.statement,
			collection.context.state().analysis.module_resolver,
		);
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
	public constructor(dictionary_types: DictionaryTypeIndexContract, typescript: TypeScriptModuleAdapterDependencies) {
		this._dictionary_types = dictionary_types;
		this._typescript = typescript;
		this._names_by_source = new WeakMap();
		this._traversals_by_scope = new WeakMap();
	}

	/** Responsibilities: _named import indexing_. **/
	public append_import_declaration(collection: ImportDeclarationCollection): void {
		const statement = collection.statement;
		this._typescript.module_analysis.string_specifier_import(statement).visit(
			 (import_data) => {
				const import_clause = import_data.declaration().importClause;
				if (import_clause === undefined) {
					return;
				}
				const named_bindings = import_clause.namedBindings;
				if (named_bindings === undefined) {
					return;
				}
				this._typescript.module_import.named_imports(named_bindings).visit(
					 (bindings) => this.append_resolved_bindings(collection, bindings),
					 () => undefined,
				);
			},
			 () => undefined,
		);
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
