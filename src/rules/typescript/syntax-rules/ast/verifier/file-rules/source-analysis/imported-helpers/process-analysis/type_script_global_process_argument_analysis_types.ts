import type {
	ProcessAnalysisResultContract,
	ProcessValueAnalysisHostContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type ts from "typescript";

export type GlobalProcessExpressionRequest = {
	readonly expression: ts.Expression;
	readonly location: ts.Node;
	readonly visited: ReadonlySet<string>;
};

export type GlobalProcessObjectLiteralRequest = {
	readonly expression: ts.ObjectLiteralExpression;
	readonly location: ts.Node;
	readonly visited: ReadonlySet<string>;
};

export type GlobalProcessConditionalLiteralRequest = {
	readonly expression: ts.ConditionalExpression;
	readonly location: ts.Node;
	readonly visited: ReadonlySet<string>;
};

export type CallableGlobalProcessExpressionAnalysis = (request: GlobalProcessExpressionRequest) => boolean;

export type GlobalProcessBinaryRequest = {
	readonly expression: ts.BinaryExpression;
	readonly location: ts.Node;
	readonly visited: ReadonlySet<string>;
};

/** Responsibilities: _global process value lookup_. **/
export interface GlobalProcessValueLookupContract {
	property_key(expression: ts.Expression, location: ts.Node): ProcessAnalysisResultContract<string>;
	known_empty_value(expression: ts.Expression, location: ts.Node, nullish_only: boolean): boolean;
}

export type { GlobalProcessValueLookupContract as GlobalProcessValueLookup };

/** Responsibilities: _global process identity lookup_. **/
export interface GlobalProcessIdentityLookupContract {
	identity_argument(call: ts.CallExpression, location: ts.Node): ProcessAnalysisResultContract<ts.Expression>;
}

export type { GlobalProcessIdentityLookupContract as GlobalProcessIdentityLookup };

/** Responsibilities: _global process shadow lookup_. **/
export interface GlobalProcessShadowLookupContract {
	identifier_shadowed(identifier: ts.Identifier, location: ts.Node): boolean;
}

export type { GlobalProcessShadowLookupContract as GlobalProcessShadowLookup };

/** Responsibilities: _global process argument host_. **/
export interface GlobalProcessArgumentHostContract extends ProcessValueAnalysisHostContract {}
