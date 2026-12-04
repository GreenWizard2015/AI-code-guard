import type { ReadonlyStringSetMap } from "src/analysis_types";

/** Responsibilities: _constructor assignment traversal scope_. **/
export type ConstructorAssignmentScope = {
	readonly fields: ReadonlyStringSetMap;
	readonly construction_bindings: Map<string, readonly string[]>;
};
