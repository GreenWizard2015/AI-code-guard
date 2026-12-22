import type ts from "typescript";

export type TypeMemberNameKind = "named" | "unsupported";
export type TypeMemberName = { readonly kind: TypeMemberNameKind; readonly value: string };

/** Responsibilities: _type member collection request_. **/
export type TypeMemberCollectionRequest = {
	readonly source_file: ts.SourceFile;
	readonly owner: string;
	readonly members: readonly ts.TypeElement[];
};

/** Responsibilities: _type member definition request_. **/
export type TypeMemberDefinitionRequest = {
	readonly source_file: ts.SourceFile;
	readonly owner: string;
	readonly member: ts.TypeElement;
	readonly name: string;
};
