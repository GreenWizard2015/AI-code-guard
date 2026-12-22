import type ts from "typescript";

export type VariableBinding = {
	readonly found: boolean;
	readonly node: ts.Node;
};

/** Responsibilities: _restricted loader binding lookup_. **/
export interface RestrictedLoaderBindingsContract {
	imported_create_require(import_local: string): boolean;
	variable_binding(request: RestrictedLoaderBindingRequest): VariableBinding;
}

export type RestrictedLoaderAliasRequest = {
	readonly alias_name: string;
	readonly location: ts.Node;
	readonly visited: ReadonlySet<string>;
};

export type RestrictedLoaderBindingRequest = {
	readonly alias_name: string;
	readonly location: ts.Node;
};

export type VariableBindingName = {
	readonly name: string;
};

export type RestrictedLoaderDeclarationRequest = {
	readonly request: RestrictedLoaderAliasRequest;
	readonly declaration: ts.VariableDeclaration;
};

export type RestrictedLoaderCallRequest = {
	readonly expression: ts.Expression;
	readonly location: ts.Node;
};
