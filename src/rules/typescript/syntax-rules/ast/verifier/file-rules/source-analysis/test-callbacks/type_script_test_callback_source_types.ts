import type { TestCallbackResolution } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type ts from "typescript";

/** Responsibilities: _callback object delivery_. **/
export type CallableTestCallbackObjectVisitor = (object: ts.ObjectLiteralExpression) => void;

/** Responsibilities: _callback expression delivery_. **/
export type CallableTestCallbackValueVisitor = (value: ts.Expression) => void;

export type CallableTestCallbackDeclarationResolver = (declaration: ts.Node) => TestCallbackResolution;

export type CallbackNameLookupRequest = {
	readonly name: string;
	readonly resolve: CallableTestCallbackDeclarationResolver;
};

export type CallbackObjectDeclarationRequest = {
	readonly declaration: ts.VariableDeclaration;
	readonly owner: string;
	readonly use_site: ts.Node;
	readonly known_aliases: ReadonlySet<string>;
	readonly visitor: CallableTestCallbackObjectVisitor;
};

export type CallbackScopeRequest = {
	readonly node: ts.Node;
};

export type CallbackObjectScopeRequest = {
	readonly node: ts.Node;
	readonly object_site: ts.Node;
	readonly requested_owner: string;
	readonly known_aliases: ReadonlySet<string>;
	readonly object_visitor: CallableTestCallbackObjectVisitor;
	readonly resolve_declaration: CallableTestCallbackObjectDeclarationResolver;
};

export type TestCallbackAssignmentRequest = {
	readonly name: string;
	readonly declaration: ts.VariableDeclaration;
	readonly location: ts.Node;
	readonly starting_scope: ts.Node;
	readonly value_visitor: CallableTestCallbackValueVisitor;
};

export type CallableTestCallbackObjectDeclarationResolver = (request: CallbackObjectDeclarationRequest) => boolean;

export type CallableTestCallbackScopeVisitor = (scope: ts.Node) => boolean;
