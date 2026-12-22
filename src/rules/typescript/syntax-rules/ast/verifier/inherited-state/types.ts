import type ts from "typescript";

/** Responsibilities: _aliased member key lookup_. **/
export type AliasedMemberKeyQuery = { readonly key: ts.Expression; readonly access: ts.ElementAccessExpression };

/** Responsibilities: _resolved member key lookup_. **/
export type ResolvedMemberKeyQuery = { readonly argument: ts.Expression; readonly access: ts.ElementAccessExpression };
