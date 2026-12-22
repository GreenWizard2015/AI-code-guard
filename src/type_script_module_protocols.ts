import type { SourceFileResolverContract } from "src/core/project-source/types";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type {
	TypeScriptModuleAdapterDependencies,
	TypeScriptSourceKind,
	TypeScriptWorkerSourceFileAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _module export resolver initialization_. **/
export type TypeScriptModuleExportsInitialization = {
	readonly project_root: string;
	readonly module_paths: TypeScriptModulePathCatalogContract;
	readonly module_cache: TypeScriptModuleCache;
	readonly typescript: TypeScriptModuleAdapterDependencies;
};

/** Responsibilities: _package import mapping lookup_. **/
export interface PackageImportMappingsContract {
	source_files(): readonly string[];
	mappings(conditions: ReadonlySet<string>): readonly TypeScriptPathMapping[];
}

/** Responsibilities: _compiler resolution bases_. **/
export type TypeScriptResolutionBases = {
	readonly base_url: string;
	readonly paths_base: string;
};

/** Responsibilities: _define TypeScript declaration resolution_. **/
export interface TypeScriptDeclarationsContract {
	exported_symbol(query: TypeScriptExportedSymbolQuery): TypeScriptModuleSymbolReference;
	direct_declaration(query: TypeScriptDirectDeclarationQuery): TypeScriptModuleSymbolReference;
}

/** Responsibilities: _TypeScript declaration definition_. **/
export interface TypeScriptDeclarationDefinitionContract {
	names(): readonly string[];
	kind(name: string): ResolvedTypeScriptDeclarationKind;
}
/** Responsibilities: _define TypeScript export-link resolution_. **/
export interface TypeScriptExportLinksContract {
	exported_target(
		file: string,
		source_file: ts.SourceFile,
		name: string,
		visited: Set<string>,
	): TypeScriptModuleSymbolReference;
	imported_binding_name(
		file: string,
		statement: ts.ImportDeclaration,
		imported_name: string,
		visited: Set<string>,
	): TypeScriptModuleSymbolReference;
}

/** Responsibilities: _TypeScript export lookup configuration_. **/
export type TypeScriptExportLookupOptions = {
	readonly file: string;
	readonly source_file: ts.SourceFile;
	readonly name: string;
	readonly visited: Set<string>;
	readonly resolver: TypeScriptModuleExportScopeContract;
	readonly module_paths: ModulePathResolverContract;
	readonly module_cache: TypeScriptModuleCache;
	readonly typescript: TypeScriptModuleAdapterDependencies;
};

/** Responsibilities: _TypeScript module resolver_. **/
export interface TypeScriptModuleResolverContract {
	module_symbol(file: string, module_name: string): string;
	resolve(reference: TypeScriptModuleSymbolReference): TypeScriptModuleSymbolReference;
	symbol_kind(resolved: TypeScriptModuleSymbolReference): ResolvedTypeScriptDeclarationKind;
}

/** Responsibilities: _module source path catalog_. **/
export interface TypeScriptModulePathCatalogContract {
	symbol(base: string): string;
	source(file: string): TypeScriptModuleSourceContract;
	policy_key(): string;
	bases(importer_file: string, module_name: string): string[];
}

/** Responsibilities: _module source access_. **/
export interface TypeScriptModuleSourceContract {
	available(): boolean;
	source_file(): ts.SourceFile;
}

/** Responsibilities: _module source creation_. **/
export type TypeScriptModuleSourceOptions = {
	readonly file: string;
	readonly runtime_module: boolean;
	readonly shared_source_files: SourceFileResolverContract;
	readonly filesystem_fallback: boolean;
	readonly loaded_source_files: Map<string, ts.SourceFile>;
	readonly source_io: ProjectSourceIOContract;
	readonly source_files: TypeScriptWorkerSourceFileAdapterProtocol;
	readonly source_kind: TypeScriptSourceKind;
};

/** Responsibilities: _module export scope_. **/
export interface TypeScriptModuleExportScopeContract {
	file_for(query: TypeScriptFileExportQuery): TypeScriptModuleSymbolReference;
	file_for_miss(query: TypeScriptFileExportQuery, cache_key: string): TypeScriptModuleSymbolReference;
	local_symbol(query: TypeScriptLocalSymbolQuery): TypeScriptModuleSymbolReference;
}

export type DeclarationIndexAddition = {
	readonly index: Map<string, ts.Statement[]>;
	readonly declaration: ts.Statement;
};

export type SymbolKindLookup = {
	readonly source_file: ts.SourceFile;
	readonly name: string;
};

/** Responsibilities: _TypeScript module symbol identity_. **/
export type TypeScriptModuleSymbolReference = {
	readonly file: string;
	readonly name: string;
};

export type TypeScriptResolvedExportsByName = Map<string, TypeScriptModuleSymbolReference>;
export type TypeScriptModuleExportCacheRequest = {
	readonly reference: TypeScriptModuleSymbolReference;
	readonly cache_key: string;
};
export type TypeScriptModuleExportCacheEntry = {
	readonly file: string;
	readonly name: string;
	readonly resolved: TypeScriptModuleSymbolReference;
};

/** Responsibilities: _recursive file export lookup_. **/
export type TypeScriptFileExportQuery = {
	readonly reference: TypeScriptModuleSymbolReference;
	readonly visited: Set<string>;
};

/** Responsibilities: _local symbol lookup_. **/
export type TypeScriptLocalSymbolQuery = {
	readonly reference: TypeScriptModuleSymbolReference;
	readonly source_file: ts.SourceFile;
	readonly visited: Set<string>;
};

/** Responsibilities: _TypeScript declaration lookup context_. **/
export type TypeScriptDeclarationLookup = {
	readonly file: string;
	readonly source_file: ts.SourceFile;
	readonly name: string;
};

/** Responsibilities: _direct declaration lookup request_. **/
export type TypeScriptDirectDeclarationQuery = {
	readonly declaration: TypeScriptDeclarationLookup;
	readonly require_export: boolean;
};

/** Responsibilities: _exported symbol lookup request_. **/
export type TypeScriptExportedSymbolQuery = {
	readonly declaration: TypeScriptDeclarationLookup;
	readonly visited: Set<string>;
};

export enum ResolvedTypeScriptDeclarationKind {
	Class = "class",
	Function = "function",
	Contract = "contract",
	Other = "other",
}

export type TypeScriptDeclarationIndex = ReadonlyMap<string, readonly ts.Statement[]>;
export type TypeScriptExportedDeclarationIndex = ReadonlyMap<string, readonly ts.Node[]>;
export type TypeScriptNamedExportLink = {
	statement: ts.ExportDeclaration;
	element: ts.ExportSpecifier;
};
export type TypeScriptNamedExportIndex = ReadonlyMap<string, readonly TypeScriptNamedExportLink[]>;
export type TypeScriptLocalImportBinding = {
	statement: ts.ImportDeclaration;
	imported_name: string;
};
export type TypeScriptPathMapping = {
	pattern: string;
	targets: readonly string[];
	base_path: string;
};
export type TypeScriptModuleResolutionOptions = {
	base_url: string;
	paths_base: string;
	package_conditions: readonly string[];
	paths: readonly TypeScriptPathMapping[];
};
/** Responsibilities: _local import binding collection_. **/
export interface TypeScriptLocalImportTableContract {
	collect(): void;
	bindings_for(name: string): readonly TypeScriptLocalImportBinding[];
}
export type TypeScriptSymbolKindIndex = Map<string, ResolvedTypeScriptDeclarationKind>;
/** Responsibilities: _module resolution contract_. **/
export interface TypeScriptModuleResolutionContract {
	non_relative_bases(module_name: string): string[];
	path_alias_configured(module_name: string): boolean;
	policy_key(filesystem_fallback: boolean): string;
}

/** Responsibilities: _project resolution cache access_. **/
export interface TypeScriptProjectResolutionCacheContract {
	resolution(project_root: string, filesystem_fallback: boolean): TypeScriptModuleResolutionContract;
}
export type TypeScriptModuleSymbolNameCache = Map<string, string>;
export type TypeScriptModuleSymbolScopeCache = Map<string, TypeScriptModuleSymbolNameCache>;
export type TypeScriptModuleSymbolCache = Map<string, TypeScriptModuleSymbolScopeCache>;
export type TypeScriptModuleCache = {
	module_symbols: TypeScriptModuleSymbolCache;
	resolved_exports: Map<string, TypeScriptModuleSymbolReference>;
	resolutions: WeakMap<ProjectSourceIOContract, TypeScriptProjectResolutionCacheContract>;
	declaration_indexes: WeakMap<ts.SourceFile, TypeScriptDeclarationIndex>;
	default_declarations: WeakMap<ts.SourceFile, readonly ts.Statement[]>;
	export_assignments: WeakMap<ts.SourceFile, readonly ts.ExportAssignment[]>;
	exported_declarations: WeakMap<ts.SourceFile, TypeScriptExportedDeclarationIndex>;
	named_export_indexes: WeakMap<ts.SourceFile, TypeScriptNamedExportIndex>;
	local_import_indexes: WeakMap<ts.SourceFile, TypeScriptLocalImportTableContract>;
	symbol_kinds: WeakMap<ts.SourceFile, TypeScriptSymbolKindIndex>;
};

/** Responsibilities: _module symbol resolution_. **/
export interface ModulePathResolverContract {
	module_symbol(file: string, module_name: string): string;
}

/** Responsibilities: _property export resolution_. **/
export interface TypeScriptPropertyModuleResolverContract extends ModulePathResolverContract {
	resolve(reference: TypeScriptModuleSymbolReference): TypeScriptModuleSymbolReference;
}

/** Responsibilities: _TypeScript module exports_. **/
export interface TypeScriptModuleExportsContract extends ModulePathResolverContract {
	resolve(reference: TypeScriptModuleSymbolReference): TypeScriptModuleSymbolReference;
	symbol_kind(resolved: TypeScriptModuleSymbolReference): ResolvedTypeScriptDeclarationKind;
}

/** Responsibilities: _TypeScript module export lookup_. **/
export interface TypeScriptModuleExportLookupContract {
	named_imports(statement: ts.Statement): ts.NamedImports[];
	imported_file(source_file: ts.SourceFile, statement: ts.Statement): string;
	resolved_exported_declaration(file: string, exported_name: string): ts.Node[];
}
