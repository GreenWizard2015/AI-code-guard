import { MathAdapter } from "src/core/math_adapter";
import { AgentPackageAssignmentSearch } from "src/core/support/task/reporting/workspace/task_selection/assignment/agent_package_assignment_search";
import { AgentPackageBin } from "src/core/support/task/reporting/workspace/task_selection/assignment/agent_package_bin";
import type { AgentPackageFeasibilityRequest } from "src/core/support/task/reporting/workspace/task_selection/assignment/types";
import type {
	AgentFindingUnit,
	AgentPackageAssignmentContext,
	AgentPackageAssignmentResult,
	AgentPackageFeasibleAssignmentContract,
	AgentPackageOwnershipContract,
	AgentPackagePlanLimits,
} from "src/task_selection_types";

/** Responsibilities: _bounded package assignments_, _capacity feasibility_. **/
export class AgentPackageFeasibleAssignment implements AgentPackageFeasibleAssignmentContract {
	private readonly _ownership: AgentPackageOwnershipContract;

	/** Responsibilities: _assignment state_. **/
	private assignment_context(
		request: AgentPackageFeasibilityRequest,
		package_numbers: readonly number[],
	): AgentPackageAssignmentContext {
		const { units, limits } = request;
		const ordered_units = [...units];
		ordered_units.sort((left, right) => right.files.length - left.files.length);
		const total_files = ordered_units.reduce((total, unit) => total + unit.files.length, 0);
		const bins = package_numbers.map((package_number) => new AgentPackageBin(package_number));
		const preserve_ownership = units.some((unit) => this._ownership.owner_for_unit(unit) > 0);
		const min_package_files = 1;
		return {
			units: ordered_units,
			bins,
			batch_size: limits.batch_size,
			min_package_files,
			target_file_count: total_files / bins.length,
			preserve_ownership,
			failed: new Set<string>(),
		};
	}

	/** Responsibilities: _single package-count feasibility search_. **/
	private search_package_count(request: AgentPackageFeasibilityRequest, count: number): AgentPackageAssignmentResult {
		const { units, limits } = request;
		const package_numbers = this._ownership.package_numbers(units, count, limits.requested_count);
		const context = this.assignment_context(request, package_numbers);
		const assignment_search = new AgentPackageAssignmentSearch(context, this._ownership);
		return assignment_search.assign();
	}

	/** Responsibilities: _assignment dependencies_. **/
	public constructor(ownership: AgentPackageOwnershipContract) {
		this._ownership = ownership;
	}

	/** Responsibilities: _feasible package assignment_. **/
	public assign(units: readonly AgentFindingUnit[], limits: AgentPackagePlanLimits): AgentPackageAssignmentResult {
		const request: AgentPackageFeasibilityRequest = { units, limits };
		const math_adapter = new MathAdapter();
		const total_files = units.reduce((total, unit) => total + unit.files.length, 0);
		if (units.length === 0 || total_files === 0) {
			return { feasible: false, bins: [] };
		}
		const maximum = math_adapter.min(limits.requested_count, total_files);
		const minimum = math_adapter.max(1, math_adapter.ceil(total_files / limits.batch_size));
		for (let count = maximum; count >= minimum; count -= 1) {
			const result = this.search_package_count(request, count);
			if (result.feasible) {
				return result;
			}
		}
		return { feasible: false, bins: [] };
	}
}
