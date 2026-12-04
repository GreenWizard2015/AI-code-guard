import type ts from "typescript";

export type TypeReferenceTraversal = {
	readonly candidate_type: ts.Node;
	readonly target_type: ts.Node;
	readonly visited: ReadonlySet<string>;
};

export type DeclarationExtensionQuery = {
	readonly declaration: ts.InterfaceDeclaration;
	readonly target_type: ts.Node;
	readonly visited: ReadonlySet<string>;
};

export type InheritanceStateQuery = {
	readonly declaration: ts.InterfaceDeclaration;
	readonly clauses: readonly ts.HeritageClause[];
	readonly target_type: ts.Node;
	readonly visited: ReadonlySet<string>;
};

export type DirectBaseComparison = {
	readonly declaration: ts.InterfaceDeclaration;
	readonly clauses: readonly ts.HeritageClause[];
	readonly source_file: ts.SourceFile;
	readonly target_type: ts.Node;
};

export type InheritanceQuery = {
	readonly clauses: readonly ts.HeritageClause[];
	readonly target_type: ts.Node;
	readonly visited: ReadonlySet<string>;
};

export type IntersectionCheck = {
	readonly intersection: ts.IntersectionTypeNode;
	readonly target_type: ts.Node;
};

export enum InterfaceExtensionResult {
	Unrelated = 0,
	BaseOnly = 1,
	BaseExtended = 2,
}
