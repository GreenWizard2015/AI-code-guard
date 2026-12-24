import type { AgentFindingUnit, AgentPackagePlanLimits } from "src/task_selection_types";

export type AgentPackageFeasibilityRequest = {
	readonly units: readonly AgentFindingUnit[];
	readonly limits: AgentPackagePlanLimits;
};
