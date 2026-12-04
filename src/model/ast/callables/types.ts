import type ts from "typescript";

/** Responsibilities: _boolean alias lookup contract_. **/
export type BooleanTypeAliasLookup = {
	source_file: ts.SourceFile;
	name: string;
};

/** Responsibilities: _boolean alias source declaration_. **/
export type BooleanTypeAliasResolution = {
	source_file: ts.SourceFile;
	declaration: ts.TypeAliasDeclaration;
};
