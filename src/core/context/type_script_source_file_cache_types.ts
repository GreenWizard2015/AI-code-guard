import type ts from "typescript";

/** Responsibilities: _TypeScript source cache entry_. **/
export type TypeScriptSourceFileCacheEntry = {
	text: string;
	script_kind: ts.ScriptKind;
	source_file: ts.SourceFile;
};

/** Responsibilities: _TypeScript source cache state_. **/
export type TypeScriptSourceFileCacheState = {
	source_files: Map<string, TypeScriptSourceFileCacheEntry>;
	source_characters: number;
	parsed_file_total: number;
};

/** Responsibilities: _TypeScript source request_. **/
export type TypeScriptSourceFileRequest = {
	file: string;
	text: string;
	script_kind: ts.ScriptKind;
};

/** Responsibilities: _TypeScript source cache access_. **/
export interface TypeScriptSourceFileCacheAdapterProtocol {
	source_file(request: TypeScriptSourceFileRequest): ts.SourceFile;
	parsed_file_total(): number;
}
