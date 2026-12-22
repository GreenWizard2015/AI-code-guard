import type ts from "typescript";

export type ProcessPropertyKeyQuery = {
	readonly expression: ts.Expression;
	readonly location: ts.Node;
	readonly visited: ReadonlySet<string>;
};

export type ProcessEmptyValueQuery = {
	readonly expression: ts.Expression;
	readonly location: ts.Node;
	readonly nullish_only: boolean;
	readonly visited: ReadonlySet<string>;
};

export type ProcessEmptyIdentifierQuery = {
	readonly identifier: ts.Identifier;
	readonly location: ts.Node;
	readonly nullish_only: boolean;
	readonly visited: ReadonlySet<string>;
};

export type IdentityFunctionQuery = {
	readonly name: string;
	readonly location: ts.Node;
};

export type ProcessGlobalShadowNameQuery = {
	readonly scope: ts.Node;
	readonly name: string;
};

export type ProcessGlobalShadowRequest = {
	readonly identifier: ts.Identifier;
	readonly location: ts.Node;
};
