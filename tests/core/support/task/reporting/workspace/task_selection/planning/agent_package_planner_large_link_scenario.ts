import type { ViolationContract } from "src/reporting_protocols";
import type { TestTargetLink } from "src/task_types";
import type { AgentPackagePlannerFindingFactory } from "tests/core/support/task/reporting/workspace/task_selection/agent_package_planner_finding_factory";

/** Responsibilities: _large-link planner fixture data_, _transitive link construction_. **/
export class AgentPackagePlannerLargeLinkScenario {
	private readonly _finding_factory: AgentPackagePlannerFindingFactory;
	private readonly _production_files: string[];
	private readonly _test_files: string[];

	/** Responsibilities: _large-link fixture construction_. **/
	public constructor(finding_factory: AgentPackagePlannerFindingFactory) {
		this._finding_factory = finding_factory;
		this._production_files = Array.from({ length: 50 }, (_unused, index) => `src/core/feature-${index}.ts`);
		this._test_files = Array.from({ length: 50 }, (_unused, index) => `tests/core/feature-${index}.test.ts`);
	}

	/** Responsibilities: _large linked planner violations_. **/
	public violations(): ViolationContract[] {
		return [
			...this._production_files.flatMap((file) => this._finding_factory.indexed(file, 1, 1, "file")),
			...this._test_files.flatMap((file) => this._finding_factory.indexed(file, 1, 1, "file")),
		];
	}

	/** Responsibilities: _transitive planner test links_. **/
	public links(): TestTargetLink[] {
		return this._test_files.map((_file, index) => ({
			test_file: this._test_files[index] ?? "",
			production_files: [
				this._production_files[index] ?? "",
				this._production_files[(index + 1) % this._production_files.length] ?? "",
			],
		}));
	}
}
