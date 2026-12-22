import type {
	UnusedFieldOwnershipIndexContract,
	UnusedSymbolReceiverContract,
} from "src/contracts/protocols/lint_runtime_protocols";
import type {
	CallableMethodFiles,
	CallableUsageDefinition,
	CallableUsageFile,
	CallableUsageReferenceSnapshot,
	MatcherClassIndexes,
	MethodFileIndexSnapshot,
} from "src/contracts/types/callable_usage_types";
import type { UnusedDefinitionMatches, UnusedSymbolDefinition } from "src/core/unused_symbol_types";
import type { UnusedFieldOwner } from "src/core/unused_symbol_types";
import type { UnusedSourceImportCache } from "src/core/unused_symbol_types";
import type { MethodReferencesByName } from "src/analysis/metrics/types";
import type { ViolationContract } from "src/reporting_protocols";
import type { ProjectSourceScanContract } from "src/source_protocols";
import type { LintSourceRecordData, PendingUnusedSymbolReference } from "src/source_types";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { AstPythonImportName } from "src/types";
import type { AstClassNode, AstTypeMemberRecord } from "src/types";
import type ts from "typescript";

/** Responsibilities: _global analysis diagnostics_. **/
export interface GlobalAnalysisStagesContract {
	collect(): ViolationContract[];
}

/** Responsibilities: _callable declaration lookup_. **/
export interface CallableUsageDeclarationsContract extends CallableUsageDeclarationIndexesContract {
	append(file: CallableUsageFile): void;
}

/** Responsibilities: _callable declaration indexes_. **/
export interface CallableUsageDeclarationIndexesContract {
	project_types(): Map<string, AstTypeMemberRecord>;
	class_nodes(): Map<string, AstClassNode>;
	matcher_classes(): MatcherClassIndexes;
}

/** Responsibilities: _callable reference indexing_. **/
export interface CallableUsageReferencesContract {
	append_file(file: CallableUsageFile): void;
	append_implementations(definitions: readonly CallableUsageDefinition[]): void;
	snapshot(contract_owner_names: ReadonlySet<string>): CallableUsageReferenceSnapshot;
}

/** Responsibilities: _protocol method candidate lookup_, _candidate cache invalidation_. **/
export interface MethodFileIndexContract {
	candidates(snapshot: MethodFileIndexSnapshot): CallableMethodFiles;
	clear(): void;
}

/** Responsibilities: _method owner reference replacement_, _reference lookup_. **/
export interface OwnerReferenceIndexContract {
	replace_file(file: CallableUsageFile): void;
	references(): MethodReferencesByName;
}

/** Responsibilities: _source ownership analysis options_. **/
export type UnusedSymbolSourceOwnershipOptions = {
	source: LintSourceRecordData;
	scanner: ProjectSourceScanContract;
	available_files: Set<string>;
	import_cache: UnusedSourceImportCache;
	receiver: UnusedSymbolReceiverContract;
	fields: UnusedFieldOwnershipIndexContract;
	callable_declarations: TypeScriptAstCallableDeclarationAdapterProtocol;
};

/** Responsibilities: _unused-symbol reference index_. **/
export interface UnusedSymbolReferenceIndexContract {
	usage_present(definition: UnusedSymbolDefinition): boolean;
	add_external_usage(file: string, name: string): void;
	add_source(source: LintSourceRecordData): void;
}

export type UnusedSymbolUsageKey = {
	file: string;
	name: string;
};

export type UnusedFieldUsageKey = {
	owner: UnusedFieldOwner;
	name: string;
};

/** Responsibilities: _unused symbol presence storage_. **/
export interface UnusedSymbolUsageStoreContract {
	record_symbol_usage(key: UnusedSymbolUsageKey): void;
	symbol_usage_present(key: UnusedSymbolUsageKey): boolean;
	record_field_usage(key: UnusedFieldUsageKey): void;
	field_usage_present(key: UnusedFieldUsageKey): boolean;
}

/** Responsibilities: _unused field ownership lookup_. **/
export interface UnusedSymbolPropertyOwnershipContract {
	property_usage_owners(
		source: LintSourceRecordData,
		receiver: ts.Expression,
		name: string,
	): readonly UnusedFieldOwner[];
	contract_fields(definition: UnusedSymbolDefinition): readonly UnusedFieldOwner[];
}

/** Responsibilities: _parameter shadow lookup_. **/
export interface UnusedSymbolParameterShadowContract {
	parameter_shadow(source: LintSourceRecordData, name: string, source_line: number): boolean;
}

export type UnusedSymbolElementAccess = {
	source: LintSourceRecordData;
	access: ts.ElementAccessExpression;
};

/** Responsibilities: _unused symbol definition collection_. **/
export interface UnusedSymbolDefinitionCollectorContract {
	definitions(): UnusedSymbolDefinition[];
}

/** Responsibilities: _reference alias registration_, _reference name expansion_. **/
export interface UnusedSymbolAliasIndexContract {
	add_source(source: LintSourceRecordData): void;
	names(source: LintSourceRecordData, name: string): string[];
}

/** Responsibilities: _symbol import resolution_. **/
export interface UnusedSymbolImportIndexContract {
	add_source(source: LintSourceRecordData): void;
	imported_definitions(reference: PendingUnusedSymbolReference): UnusedDefinitionMatches;
}

/** Responsibilities: _unused property usage lookup_. **/
export interface UnusedSymbolPropertyUsageIndexContract {
	add_source(source: LintSourceRecordData): void;
	usage_present(definition: UnusedSymbolDefinition): boolean;
}

/** Responsibilities: _Python imported-symbol path traversal_. **/
export interface PythonReexportTraversalContract {
	symbol_name(): string;
	source(): LintSourceRecordData;
	fork(name: string, source: LintSourceRecordData): PythonReexportTraversalContract;
	enter(): boolean;
	unique_definitions(definitions: UnusedDefinitionMatches): UnusedDefinitionMatches;
}

/** Responsibilities: _per-file symbol name lookup_. **/
export interface UnusedSymbolFileNameBucketsContract {
	all(): UnusedDefinitionMatches;
	named(names: readonly string[]): UnusedDefinitionMatches;
	exact(name: string): UnusedDefinitionMatches;
}

/** Responsibilities: _Python source definition lookup_. **/
export interface UnusedSymbolDefinitionLookupContract {
	for_file(file: string): UnusedSymbolFileNameBucketsContract;
}

/** Responsibilities: _Python re-export graph configuration_. **/
export type PythonReexportGraphOptions = {
	scanner: ProjectSourceScanContract;
	available_files: Set<string>;
	alias_index: UnusedSymbolAliasIndexContract;
	definitions: UnusedSymbolDefinitionLookupContract;
	sources_by_path: ReadonlyMap<string, LintSourceRecordData>;
	exports_by_file: ReadonlyMap<string, PythonExportNames>;
};

/** Responsibilities: _Python re-export graph operations_. **/
export interface PythonReexportGraphContract {
	exports_name(file: string, name: string): boolean;
	resolve(traversal: PythonReexportTraversalContract): UnusedDefinitionMatches;
}

/** Responsibilities: _TypeScript re-export resolution_. **/
export interface TypeScriptReexportGraphContract {
	invalidate(): void;
	resolve_import(importer_path: string, binding_name: string): UnusedSymbolDefinition[];
}

/** Responsibilities: _TypeScript import binding lookup_. **/
export interface TypeScriptImportBindingIndexContract {
	invalidate(): void;
	targets(importer_path: string, binding_name: string): readonly TypeScriptReexportTarget[];
}

/** Responsibilities: _TypeScript re-export traversal_. **/
export interface TypeScriptReexportWalkerContract {
	resolve(query: TypeScriptReexportTarget): UnusedSymbolDefinition[];
}

export type PythonExportNames = ReadonlySet<string>;

export type PythonExportNamesByFile = Map<string, PythonExportNames>;

export type PythonReexportEdge = {
	source: LintSourceRecordData;
	target: LintSourceRecordData;
	imported: AstPythonImportName;
	traversal: PythonReexportTraversalContract;
};

export type PythonResolvedImportBinding = {
	target: LintSourceRecordData;
	imported: AstPythonImportName;
};

/** Responsibilities: _TypeScript re-export target identity_. **/
export type TypeScriptReexportTarget = {
	readonly source: LintSourceRecordData;
	readonly name: string;
};

export type TypeScriptReexportImportTargets = ReadonlyMap<string, readonly TypeScriptReexportTarget[]>;
export type TypeScriptReexportImportCache = Map<ts.SourceFile, TypeScriptReexportImportTargets>;
export type TypeScriptReexportDefinitionNameCache = Map<string, UnusedSymbolDefinition[]>;
export type TypeScriptReexportDefinitionCache = Map<string, TypeScriptReexportDefinitionNameCache>;

/** Responsibilities: _TypeScript re-export traversal state_. **/
export type TypeScriptReexportTraversal = {
	pending: TypeScriptReexportTarget[];
	visited: Set<string>;
	found: Map<string, UnusedSymbolDefinition>;
};
