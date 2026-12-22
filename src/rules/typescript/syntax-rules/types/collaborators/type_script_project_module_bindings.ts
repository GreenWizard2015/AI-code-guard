import type { RuleContextContract } from "src/linting/types";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type {
	NamedImportedProjectClassQuery,
	NamedProjectClassImportQuery,
	NamespaceImportClassification,
	NamespaceImportedProjectClassQuery,
	ProjectClassImportSymbolQuery,
	ProjectImportStatementLookup,
	TypeScriptProjectModuleBindingsContract,
} from "src/rules/typescript/syntax-rules/types/collaborators/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionLiteralAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import { ResolvedTypeScriptDeclarationKind } from "src/type_script_module_protocols";
import type {
	TypeScriptModuleExportsContract,
	TypeScriptModuleSymbolReference,
} from "src/type_script_module_protocols";
import type ts from "typescript";

/** Responsibilities: _named project class lookup_, _namespace project class lookup_. **/
export class TypeScriptProjectModuleBindings implements TypeScriptProjectModuleBindingsContract {
	private readonly _context: RuleContextContract;
	private readonly _source_file: ts.SourceFile;
	private readonly _module_resolver: TypeScriptModuleExportsContract;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _string_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _named_class_cache: Map<string, boolean>;
	private readonly _namespace_class_cache: Map<string, boolean>;

	/** Responsibilities: _named import symbol lookup_. **/
	private named_import_symbol(query: NamedImportedProjectClassQuery): TypeScriptModuleSymbolReference {
		for (const statement of this._source_file.statements) {
			if (!this._module_bindings.is_import_declaration(statement)) {
				continue;
			}
			const symbol = this.imported_symbol({ statement, class_name: query.class_name });
			if (symbol.file.length > 0) {
				return symbol;
			}
		}
		return { file: "", name: "" };
	}

	/** Responsibilities: _named import declaration resolution_. **/
	private imported_symbol(query: ProjectImportStatementLookup): TypeScriptModuleSymbolReference {
		if (!this._string_literals.is_string_literal(query.statement.moduleSpecifier)) {
			return { file: "", name: "" };
		}
		const clause = query.statement.importClause;
		if (clause === undefined || clause.isTypeOnly) {
			return { file: "", name: "" };
		}
		const module_file = this._module_resolver.module_symbol(
			this._source_file.fileName,
			query.statement.moduleSpecifier.text,
		);
		const import_query: ProjectClassImportSymbolQuery = { clause, local_class_name: query.class_name, module_file };
		return this.class_import_symbol(import_query);
	}

	/** Responsibilities: _class import symbol selection_. **/
	private class_import_symbol(query: ProjectClassImportSymbolQuery): TypeScriptModuleSymbolReference {
		const default_symbol = this.default_import_symbol(query);
		if (default_symbol.file.length > 0) {
			return default_symbol;
		}
		const named_bindings = query.clause.namedBindings;
		if (named_bindings === undefined) {
			return { file: "", name: "" };
		}
		if (!this._module_bindings.is_named_imports(named_bindings)) {
			return { file: "", name: "" };
		}
		const named_query: NamedProjectClassImportQuery = {
			named_bindings,
			local_class_name: query.local_class_name,
			module_file: query.module_file,
		};
		return this.named_clause_symbol(named_query);
	}

	/** Responsibilities: _default class import resolution_. **/
	private default_import_symbol(query: ProjectClassImportSymbolQuery): TypeScriptModuleSymbolReference {
		if (query.clause.name === undefined || query.clause.name.text !== query.local_class_name) {
			return { file: "", name: "" };
		}
		return this._module_resolver.resolve({ file: query.module_file, name: "default" });
	}

	/** Responsibilities: _named class import resolution_. **/
	private named_clause_symbol(query: NamedProjectClassImportQuery): TypeScriptModuleSymbolReference {
		for (const element of query.named_bindings.elements) {
			if (element.isTypeOnly || element.name.text !== query.local_class_name) {
				continue;
			}
			let imported_name = element.name.text;
			if (element.propertyName !== undefined) {
				imported_name = element.propertyName.text;
			}
			return this._module_resolver.resolve({ file: query.module_file, name: imported_name });
		}
		return { file: "", name: "" };
	}

	/** Responsibilities: _project class symbol classification_. **/
	private is_project_class(symbol: TypeScriptModuleSymbolReference): boolean {
		if (symbol.file.length === 0) {
			return false;
		}
		const is_project_file = this._context.state().analysis.source_resolver.contains_source_file(symbol.file);
		if (!is_project_file) {
			return false;
		}
		return this._module_resolver.symbol_kind(symbol) === ResolvedTypeScriptDeclarationKind.Class;
	}

	/** Responsibilities: _namespace import module resolution_. **/
	private namespace_module(namespace_name: string): string {
		for (const statement of this._source_file.statements) {
			const classification = this.namespace_import_classification(statement, namespace_name);
			if (!classification.is_namespace_import) {
				continue;
			}
			return this._module_resolver.module_symbol(this._source_file.fileName, classification.module_specifier);
		}
		return "";
	}

	/** Responsibilities: _namespace import classification_. **/
	private namespace_import_classification(
		statement: ts.Statement,
		namespace_name: string,
	): NamespaceImportClassification {
		if (!this._module_bindings.is_import_declaration(statement)) {
			return { is_namespace_import: false, module_specifier: "" };
		}
		if (!this._string_literals.is_string_literal(statement.moduleSpecifier)) {
			return { is_namespace_import: false, module_specifier: "" };
		}
		const clause = statement.importClause;
		if (clause === undefined || clause.isTypeOnly || clause.namedBindings === undefined) {
			return { is_namespace_import: false, module_specifier: "" };
		}
		if (!this._module_bindings.is_namespace_import(clause.namedBindings)) {
			return { is_namespace_import: false, module_specifier: "" };
		}
		if (clause.namedBindings.name.text !== namespace_name) {
			return { is_namespace_import: false, module_specifier: "" };
		}
		return { is_namespace_import: true, module_specifier: statement.moduleSpecifier.text };
	}

	/** Responsibilities: _project module binding setup_. **/
	public constructor(context: RuleContextContract, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._context = context;
		this._source_file = context.state().source.source_file;
		this._module_resolver = context.state().analysis.module_resolver;
		this._module_bindings = ast_adapters.module_analysis.module_bindings;
		this._string_literals = ast_adapters.expressions.literals;
		this._named_class_cache = new Map();
		this._namespace_class_cache = new Map();
	}

	/** Responsibilities: _named project class lookup_. **/
	public named_import_class(query: NamedImportedProjectClassQuery): boolean {
		const cached = this._named_class_cache.get(query.class_name);
		if (cached !== undefined) {
			return cached;
		}
		const symbol = this.named_import_symbol(query);
		const is_project_class = this.is_project_class(symbol);
		this._named_class_cache.set(query.class_name, is_project_class);
		return is_project_class;
	}

	/** Responsibilities: _namespace project class lookup_. **/
	public namespace_import_class(query: NamespaceImportedProjectClassQuery): boolean {
		const key = `${query.namespace_name}.${query.class_name}`;
		const cached = this._namespace_class_cache.get(key);
		if (cached !== undefined) {
			return cached;
		}
		const module_file = this.namespace_module(query.namespace_name);
		if (module_file.length === 0) {
			this._namespace_class_cache.set(key, false);
			return false;
		}
		const symbol = this._module_resolver.resolve({ file: module_file, name: query.class_name });
		const is_project_class = this.is_project_class(symbol);
		this._namespace_class_cache.set(key, is_project_class);
		return is_project_class;
	}
}
