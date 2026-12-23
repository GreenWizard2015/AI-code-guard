import type { ViolationContent } from "src/model_types";
import type { NormalizedAstFile } from "src/types";
import type { NamingCandidates, NamingIndex, NamingMatches } from "src/typescript_analysis_types";
import type ts from "typescript";

export type TypeScriptModuleDeclarationStatement = {
	declaration: ts.VariableDeclaration;
	statement: ts.VariableStatement;
};

/** Responsibilities: _naming candidate semantics_. **/
export interface NamingValidationCandidateContract {
	violation_content(): ViolationContent;
}

/** Responsibilities: _naming index lookup_. **/
export interface NamingIndexAnalysisContract {
	index(source_file: ts.SourceFile, normalized_ast: NormalizedAstFile): NamingIndex;
	index_candidates(candidates: NamingCandidates, index: NamingIndex): NamingMatches;
}
