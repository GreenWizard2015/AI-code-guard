import type ts from "typescript";

export type ImportedHelperModuleMetadata = {
	readonly direct_markers: readonly string[];
	readonly import_specifiers: readonly string[];
};

export type ImportedHelperModuleMetadataRequest = {
	readonly source: ts.SourceFile;
	readonly source_path: string;
};


export type ImportedHelperModuleMarkersRequest = {
	readonly source: ts.SourceFile;
	readonly source_path: string;
	readonly visited: ReadonlySet<string>;
};

export type ImportedHelperSourceRequest = {
	readonly source: ts.SourceFile;
};

export type ImportedHelperProjectMarkerCache = {
	readonly metadata_by_path: Map<string, ImportedHelperModuleMetadata>;
};
