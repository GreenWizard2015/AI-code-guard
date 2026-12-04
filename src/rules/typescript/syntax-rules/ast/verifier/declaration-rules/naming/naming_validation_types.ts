import type { ViolationContent } from "src/model_types";

/** Responsibilities: _naming candidate semantics_. **/
export interface NamingValidationCandidateContract {
	violation_content(): ViolationContent;
}
