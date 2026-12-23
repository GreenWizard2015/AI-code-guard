import type ts from "typescript";

/** Responsibilities: _dynamic member expression_, _dynamic member analysis node_. **/
export type DynamicMemberAliasSite = {
	readonly expression: ts.Expression;
	readonly node: ts.Node;
};
