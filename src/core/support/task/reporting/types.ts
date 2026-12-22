import type { TaskViolationSuppression } from "src/model_types";
import type { RuleScopeCategory } from "src/model/types";
import type { TaskViolationPathContract, ViolationContract } from "src/reporting_protocols";

export type TaskScopedViolationPath = {
	path: TaskViolationPathContract;
	absolute_path: string;
};

export type TaskViolationVisibilityQuery = {
	violation: ViolationContract;
	directory_paths: readonly TaskScopedViolationPath[];
	placement_paths: readonly TaskScopedViolationPath[];
};

export const TASK_FILE_PLAN_SCOPE_UNAVAILABLE: "unavailable" = "unavailable";

export type TaskFilePlanScopeCategory = {
	readonly value: string;
};

export type TaskFilePlanPath = {
	path: string;
	visible: readonly ViolationContract[];
	suppressed: readonly TaskViolationSuppression[];
	broadest_scope_category: TaskFilePlanScopeCategory;
	selected_paths: ReadonlySet<string>;
	selected_violations: ReadonlySet<ViolationContract>;
};

export type TaskFilePlanRowsContext = {
	ordered_paths: readonly string[];
	visible_by_path: ReadonlyMap<string, ViolationContract[]>;
	suppressed_by_path: ReadonlyMap<string, TaskViolationSuppression[]>;
	scope_categories: ReadonlyMap<string, RuleScopeCategory>;
	selected_paths: ReadonlySet<string>;
	selected_violations: ReadonlySet<ViolationContract>;
};

export type TaskFilePlanScopeLabels = {
	scope_category: string;
	in_batch_rules: string;
	deferred_rules: string;
};
