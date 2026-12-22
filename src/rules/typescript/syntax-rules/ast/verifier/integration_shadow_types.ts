import type ts from "typescript";

export type FunctionScopedDeclarationQuery = {
	readonly candidate: ts.Node;
	readonly variable_name: string;
};

export type ForOfBindingQuery = {
	readonly loop: ts.ForOfStatement;
	readonly imported_name: string;
};

export type ForInBindingQuery = {
	readonly loop: ts.ForInStatement;
	readonly imported_name: string;
};

export type CatchBindingQuery = {
	readonly catch_clause: ts.CatchClause;
	readonly imported_name: string;
};

export type ParameterBindingQuery = {
	readonly callable: ts.SignatureDeclaration;
	readonly imported_name: string;
};

export type BlockBindingQuery = {
	readonly block: ts.Block;
	readonly imported_name: string;
};

export type DeclarationBindingQuery = {
	readonly statement: ts.Statement;
	readonly imported_name: string;
};

export type VariableStatementBindingQuery = {
	readonly statement: ts.VariableStatement;
	readonly imported_name: string;
};

export type ScopeShadowQuery = {
	readonly scope_node: ts.Node;
	readonly imported_name: string;
};

export type BlockVariableShadowQuery = {
	readonly body: ts.Block;
	readonly variable_name: string;
};

export type CallableBodyShadowQuery = {
	readonly body: ts.ConciseBody;
	readonly variable_name: string;
};

export type FunctionVariableShadowQuery = {
	readonly callable_node: ts.Node;
	readonly variable_name: string;
};
