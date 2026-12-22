import type { ParsedFile } from "src/analysis/metrics/types";

/** Responsibilities: _callable source groups_. **/
export type CallableUsageSourceGroups = {
	test_files: ParsedFile[];
	production_files: ParsedFile[];
};
