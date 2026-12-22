import type { TypeScriptStringAliasResolution } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type ts from "typescript";

export type ExpressionValueRequest = {
	readonly expression: ts.Expression;
	readonly expression_site: ts.Node;
	readonly visited: ReadonlySet<string>;
};

export type IdentifierLookupRequest = {
	readonly name: string;
	readonly use_site: ts.Node;
	readonly visited: ReadonlySet<string>;
};

export type DeclarationLookupRequest = {
	readonly name: string;
	readonly declaration: ts.VariableDeclaration;
	readonly assignment_site: ts.Node;
	readonly visited: ReadonlySet<string>;
};

export type StatementLookupRequest = {
	readonly statement: ts.Statement;
	readonly name: string;
	readonly assignment_site: ts.Node;
	readonly visited: ReadonlySet<string>;
};

export type ScopeLookupRequest = {
	readonly name: string;
	readonly scope: ts.Node;
	readonly assignment_site: ts.Node;
	readonly visited: ReadonlySet<string>;
};

export type AssignmentLookupRequest = {
	readonly scope: ts.Node;
	readonly name: string;
	readonly declaration: ts.VariableDeclaration;
	readonly assignment_site: ts.Node;
	readonly visited: ReadonlySet<string>;
};

export type AssignmentBoundaryRequest = {
	readonly node: ts.Node;
	readonly scope: ts.Node;
	readonly name: string;
};

export type BlockRedeclarationRequest = {
	readonly block: ts.Block;
	readonly name: string;
};

export type AssignmentNameRequest = {
	readonly node: ts.BinaryExpression;
	readonly name: string;
};

export type AssignmentSearchState = {
	latest_position: number;
	resolution: TypeScriptStringAliasResolution;
};

export type AssignmentTraversalRequest = {
	readonly node: ts.Node;
	readonly lookup: AssignmentLookupRequest;
	readonly use_position: number;
	readonly declaration_position: number;
};

export type AssignmentRecordingRequest = {
	readonly node: ts.BinaryExpression;
	readonly lookup: AssignmentLookupRequest;
	readonly position: number;
};

/** Responsibilities: _string alias expression resolution_. **/
export interface TypeScriptStringAliasExpressionResolverContract {
	resolve_expression(request: ExpressionValueRequest): string;
}
