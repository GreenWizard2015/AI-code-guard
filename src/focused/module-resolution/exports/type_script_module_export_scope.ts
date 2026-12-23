import { MODULE_CACHE_KEY_SEPARATOR } from "src/constants";
import { TypeScriptDeclarationTable } from "src/focused/module-resolution/declarations/type_script_declaration_table";
import { TypeScriptLocalImportTable } from "src/focused/module-resolution/declarations/type_script_local_import_table";
import { TypeScriptExportLinksTable } from "src/focused/module-resolution/exports/type_script_export_links_table";
import type { TypeScriptModuleExportScopeOptions } from "src/focused/module-resolution/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptExportedSymbolQuery,
	TypeScriptFileExportQuery,
	TypeScriptLocalImportTableContract,
	TypeScriptLocalSymbolQuery,
	TypeScriptModuleCache,
	TypeScriptModuleSymbolReference,
} from "src/type_script_module_protocols";
import type { TypeScriptDeclarationsContract, TypeScriptExportLinksContract } from "src/type_script_module_protocols";
import type {
	TypeScriptModuleExportScopeContract,
	TypeScriptModulePathCatalogContract,
} from "src/type_script_module_protocols";
import type { TypeScriptDirectDeclarationQuery } from "src/type_script_module_protocols";
import type ts from "typescript";

/** Responsibilities: _recursive export traversal_, _local import resolution_. **/
export class TypeScriptModuleExportScope implements TypeScriptModuleExportScopeContract {
	private readonly _declarations: TypeScriptDeclarationsContract;
	private readonly _links: TypeScriptExportLinksContract;
	private readonly _module_paths: TypeScriptModulePathCatalogContract;
	private readonly _cache_prefix: string;
	private readonly _resolved_exports: Map<string, TypeScriptModuleSymbolReference>;
	private readonly _module_cache: TypeScriptModuleCache;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _local import binding cache_. **/
	private local_import_table(source_file: ts.SourceFile): TypeScriptLocalImportTableContract {
		const cached = this._module_cache.local_import_indexes.get(source_file);
		if (cached !== undefined) {
			return cached;
		}
		const table = new TypeScriptLocalImportTable(source_file, this._typescript);
		table.collect();
		this._module_cache.local_import_indexes.set(source_file, table);
		return table;
	}

	/** Responsibilities: _source export resolution_. **/
	private file_export_resolution(
		file: string,
		name: string,
		visited: Set<string>,
		cache_key: string,
	): TypeScriptModuleSymbolReference {
		const module_source = this._module_paths.source(file);
		if (!module_source.available()) {
			return { file: "", name: "" };
		}
		const declaration = { file, name, source_file: module_source.source_file() };
		const export_query: TypeScriptExportedSymbolQuery = { declaration, visited };
		const resolved = this._declarations.exported_symbol(export_query);
		if (resolved.file.length > 0) {
			this._resolved_exports.set(cache_key, resolved);
		}
		return resolved;
	}

	/** Responsibilities: _recursive resolver initialization_. **/
	public constructor(options: TypeScriptModuleExportScopeOptions) {
		this._module_paths = options.module_paths;
		this._cache_prefix = `${options.project_root}${MODULE_CACHE_KEY_SEPARATOR}${options.module_paths.policy_key()}${MODULE_CACHE_KEY_SEPARATOR}`;
		this._module_cache = options.module_cache;
		this._typescript = options.typescript;
		this._resolved_exports = options.module_cache.resolved_exports;
		this._links = new TypeScriptExportLinksTable(
			this,
			options.module_resolver,
			options.module_cache,
			options.typescript,
		);
		this._declarations = new TypeScriptDeclarationTable(
			options.declaration_index,
			this._links,
			this,
			options.typescript,
		);
	}

	/** Responsibilities: _source file export lookup_. **/
	public file_for(query: TypeScriptFileExportQuery): TypeScriptModuleSymbolReference {
		const { reference } = query;
		const { file, name } = reference;
		const cache_key = `${this._cache_prefix}${file}${MODULE_CACHE_KEY_SEPARATOR}${name}`;
		const cached = this._resolved_exports.get(cache_key);
		if (cached !== undefined) {
			return cached;
		}
		return this.file_for_miss(query, cache_key);
	}

	/** Responsibilities: _uncached source export lookup_. **/
	public file_for_miss(query: TypeScriptFileExportQuery, cache_key: string): TypeScriptModuleSymbolReference {
		const { reference, visited } = query;
		const { file, name } = reference;
		const visit_key = `${file}:${name}`;
		if (visited.has(visit_key)) {
			return { file: "", name: "" };
		}
		visited.add(visit_key);
		return this.file_export_resolution(file, name, visited, cache_key);
	}

	/** Responsibilities: _local symbol resolution_. **/
	public local_symbol(query: TypeScriptLocalSymbolQuery): TypeScriptModuleSymbolReference {
		const { reference, source_file, visited } = query;
		const { file, name } = reference;
		const declaration = { file, source_file, name };
		const declaration_query: TypeScriptDirectDeclarationQuery = { declaration, require_export: false };
		const direct = this._declarations.direct_declaration(declaration_query);
		if (direct.file.length > 0) {
			return direct;
		}
		for (const binding of this.local_import_table(source_file).bindings_for(name)) {
			const resolved = this._links.imported_binding_name(file, binding.statement, binding.imported_name, visited);
			if (resolved.file.length > 0) {
				return resolved;
			}
		}
		return { file: "", name: "" };
	}
}
