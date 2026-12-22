import type ts from "typescript";

export type UnusedSymbolKind = string;

export type UnusedSymbolOwnerKind = "module" | "class" | "type";

export type UnusedSymbolDefinition = {
	file: string;
	line: number;
	name: string;
	kind: UnusedSymbolKind;
	owner: string;
	owner_kind: UnusedSymbolOwnerKind;
	contract_names: readonly string[];
};

export type UnusedSymbolDefinitionCollection = {
	all: UnusedSymbolDefinition[];
	by_file: Map<string, UnusedSymbolDefinition[]>;
};

export type UnusedImporterNameBuckets = Map<string, UnusedSymbolDefinition[]>;

export type UnusedImporterDefinitionBuckets = Map<string, UnusedImporterNameBuckets>;

export type UnusedSymbolNameBuckets = Map<string, UnusedSymbolDefinition[]>;

export type UnusedDefinitionMatches = readonly UnusedSymbolDefinition[];

export type UnusedSourceDefinitionCache = Map<string, UnusedDefinitionMatches>;

export type UnusedImportedDefinitionCache = Map<string, UnusedSourceDefinitionCache>;

export type UnusedSourceImportFiles = ReadonlySet<string>;

export type UnusedSourceImportCache = Map<string, UnusedSourceImportFiles>;

export type UnusedSymbolAliasMap = ReadonlyMap<string, string>;

export type UnusedSymbolAliasCache = Map<string, UnusedSymbolAliasMap>;

export type UnusedSymbolUsageNames = Set<string>;

export type UnusedSymbolUsageByFile = Map<string, UnusedSymbolUsageNames>;

export type UnusedFieldUsageByOwner = Map<string, UnusedSymbolUsageNames>;

export type UnusedFieldUsageByFile = Map<string, UnusedFieldUsageByOwner>;

export type UnusedFieldOwner = { file: string; owner: string };

export type UnusedFieldOwnerRecord = { file: string; owner: string; source_file: string };

export type UnusedFieldOwnerIndex = Map<string, UnusedFieldOwnerRecord[]>;

export type UnusedTypeFieldIndex = Map<string, UnusedFieldOwner[]>;

export type UnusedParameterInterval = { start: number; end: number };

export type UnusedParameterIntervalIndex = Map<string, UnusedParameterInterval[]>;

export type UnusedParameterIntervalCache = WeakMap<ts.SourceFile, UnusedParameterIntervalIndex>;
