import type ts from "typescript";
import type { NamingCandidates } from "src/typescript_analysis_types";

/** Responsibilities: _naming candidate kinds_. **/
export enum TypeScriptNamingCandidateKind {
	Binding = "binding",
	Import = "import",
	Callable = "callable",
	Property = "property-helper",
	Type = "type",
	None = "none",
}

/** Responsibilities: _adapter member classification_. **/
export interface TypeScriptAdapterMemberIndexContract {
	api_predicate(candidate: ts.Node): boolean;
	protocol_member(candidate: ts.Node): boolean;
}

/** Responsibilities: _naming candidate extraction_. **/
export interface TypeScriptNamingCandidatesContract {
	candidates_for(candidate_node: ts.Node): NamingCandidates;
}
