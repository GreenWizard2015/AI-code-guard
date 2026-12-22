import { SHARED_MODULE_CACHES } from "src/constants";
import { TypeScriptModuleExportsContext } from "src/focused/module-resolution/exports/type_script_module_exports_context";
import { TypeScriptModulePathCatalog } from "src/focused/type_module_resolution/type_script_module_path_catalog";
import { TypeScriptProjectResolutionCache } from "src/focused/type_module_resolution/type_script_project_resolution_cache";
import type { ModuleExportsOptions } from "src/parser/analysis/module-resolution/types";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionLiteralAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptModuleExportLookupContract,
	TypeScriptModuleExportsContract,
} from "src/type_script_module_protocols";
import type { TypeScriptModuleCache } from "src/type_script_module_protocols";
import type ts from "typescript";

/** Responsibilities: _import declaration inspection_, _export declaration resolution_. **/
export class TypeScriptModuleExports implements TypeScriptModuleExportLookupContract {
	private readonly _import_resolver: TypeScriptModuleExportsContract;
	private readonly _source_catalog: TypeScriptModulePathCatalog;
	private readonly _module_cache: TypeScriptModuleCache;
	private readonly _callable_declarations: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;

	/** Responsibilities: _resolution exported variable declaration_. **/
	private exported_variable(
		variable_statement: ts.VariableStatement,
		variable_export_name: string,
	): ts.VariableDeclaration[] {
		for (const declaration of variable_statement.declarationList.declarations) {
			if (declaration.name.getText(variable_statement.getSourceFile()) === variable_export_name) {
				return [declaration];
			}
		}
		return [];
	}

	/** Responsibilities: _exported declaration index construction_. **/
	private declaration_index(indexed_file: ts.SourceFile): ReadonlyMap<string, readonly ts.Node[]> {
		const cached = this._module_cache.exported_declarations.get(indexed_file);
		if (cached !== undefined) {
			return cached;
		}
		const index = new Map<string, ts.Node[]>();
		for (const statement of indexed_file.statements) {
			this.append_function_declaration(index, statement);
			this.append_variable_declarations(index, statement, indexed_file);
		}
		this._module_cache.exported_declarations.set(indexed_file, index);
		return index;
	}

	/** Responsibilities: _exported function declaration indexing_. **/
	private append_function_declaration(index: Map<string, ts.Node[]>, function_statement: ts.Statement): void {
		if (!this._callable_declarations.is_function_declaration(function_statement)) {
			return;
		}
		if (function_statement.name === undefined) {
			return;
		}
		index.set(function_statement.name.text, [function_statement]);
	}

	/** Responsibilities: _exported variable declaration indexing_. **/
	private append_variable_declarations(
		index: Map<string, ts.Node[]>,
		variable_statement: ts.Statement,
		variable_source: ts.SourceFile,
	): void {
		if (!this._member_declarations.is_variable_statement(variable_statement)) {
			return;
		}
		for (const declaration of variable_statement.declarationList.declarations) {
			const name = declaration.name.getText(variable_source);
			const declarations = index.get(name);
			if (declarations === undefined) {
				index.set(name, [declaration]);
				continue;
			}
			declarations.push(declaration);
		}
	}

	/** Responsibilities: _TypeScript import resolver initialization_. **/
	public constructor(options: ModuleExportsOptions) {
		const { project_root, source_files, filesystem_fallback, source_io, path_adapter, ast_adapters } = options;
		this._callable_declarations = ast_adapters.declarations.callables;
		this._member_declarations = ast_adapters.declarations.members;
		this._expression_literals = ast_adapters.expressions.literals;
		this._module_bindings = ast_adapters.module_analysis.module_bindings;
		const source_resolver = source_files;
		let source_caches = SHARED_MODULE_CACHES.get(source_resolver);
		if (source_caches === undefined) {
			source_caches = new WeakMap<ProjectSourceIOContract, TypeScriptModuleCache>();
			SHARED_MODULE_CACHES.set(source_resolver, source_caches);
		}
		const cached = source_caches.get(source_io);
		if (cached !== undefined) {
			this._module_cache = cached;
		} else {
			const created: TypeScriptModuleCache = {
				module_symbols: new Map(),
				resolved_exports: new Map(),
				resolutions: new WeakMap(),
				declaration_indexes: new WeakMap(),
				default_declarations: new WeakMap(),
				export_assignments: new WeakMap(),
				exported_declarations: new WeakMap(),
				named_export_indexes: new WeakMap(),
				local_import_indexes: new WeakMap(),
				symbol_kinds: new WeakMap(),
			};
			source_caches.set(source_io, created);
			this._module_cache = created;
		}
		let project_resolutions = this._module_cache.resolutions.get(source_io);
		if (project_resolutions === undefined) {
			project_resolutions = new TypeScriptProjectResolutionCache(source_io, path_adapter, ast_adapters.typescript);
			this._module_cache.resolutions.set(source_io, project_resolutions);
		}
		if (this._module_cache.symbol_kinds === undefined) {
			this._module_cache.symbol_kinds = new WeakMap();
		}
		const resolution = project_resolutions.resolution(project_root, filesystem_fallback);
		this._source_catalog = new TypeScriptModulePathCatalog({
			project_root,
			shared_source_files: source_resolver,
			filesystem_fallback,
			resolution,
			source_io,
			path_adapter,
			source_files: ast_adapters.compiler.source_files,
		});
		const resolver_factory = new TypeScriptModuleExportsContext({
			project_root,
			source_files,
			filesystem_fallback,
			source_io,
			path_adapter,
			typescript: ast_adapters.typescript,
		});
		this._import_resolver = resolver_factory.module_exports();
	}

	/** Responsibilities: _collection named import bindings_. **/
	public named_imports(import_statement: ts.Statement): ts.NamedImports[] {
		if (!this._module_bindings.is_import_declaration(import_statement)) {
			return [];
		}
		const import_clause = import_statement.importClause;
		if (import_clause === undefined) {
			return [];
		}
		const bindings = import_clause.namedBindings;
		if (bindings === undefined) {
			return [];
		}
		if (!this._module_bindings.is_named_imports(bindings)) {
			return [];
		}
		return [bindings];
	}

	/** Responsibilities: _resolution source file path_. **/
	public imported_file(importer_source: ts.SourceFile, import_statement: ts.Statement): string {
		if (!this._module_bindings.is_import_declaration(import_statement)) {
			return "";
		}
		if (!this._expression_literals.is_string_literal(import_statement.moduleSpecifier)) {
			return "";
		}
		const file = this._import_resolver.module_symbol(importer_source.fileName, import_statement.moduleSpecifier.text);
		if (file !== undefined) {
			return file;
		}
		return "";
	}

	/** Responsibilities: _resolution named exported declaration_. **/
	public exported_declaration(export_statement: ts.Statement, declaration_name: string): ts.Node[] {
		if (this._callable_declarations.is_function_declaration(export_statement)) {
			const name = export_statement.name;
			if (name !== undefined && name.text === declaration_name) {
				return [export_statement];
			}
		}
		if (!this._member_declarations.is_variable_statement(export_statement)) {
			return [];
		}
		return this.exported_variable(export_statement, declaration_name);
	}

	/** Responsibilities: _resolution forwarded exported declaration_. **/
	public resolved_exported_declaration(file: string, resolved_name: string): ts.Node[] {
		const resolved = this._import_resolver.resolve({ file, name: resolved_name });
		if (resolved.file.length === 0) {
			return [];
		}
		const source_file = this._source_catalog.source(resolved.file).source_file();
		const declarations = this.declaration_index(source_file).get(resolved.name);
		if (declarations !== undefined) {
			return [...declarations];
		}
		return [];
	}
}
