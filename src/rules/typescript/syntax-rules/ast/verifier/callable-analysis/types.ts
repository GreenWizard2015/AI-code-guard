import type { AstCallableNode, AstClassNode } from "src/types";
import type { ClassParameterAnalysis } from "src/typescript_analysis_types";

/** Responsibilities: _shared parameter method diagnostics_. **/
export type ClassMethodDiagnosticRequest = {
	readonly analysis: ClassParameterAnalysis;
	readonly method_nodes: readonly AstCallableNode[];
};

/** Responsibilities: _shared parameter class matching_. **/
export type ClassMatchingRequest = {
	readonly analysis: ClassParameterAnalysis;
	readonly class_node: AstClassNode;
	readonly declaration_line: number;
	readonly declaration_name: string;
};
