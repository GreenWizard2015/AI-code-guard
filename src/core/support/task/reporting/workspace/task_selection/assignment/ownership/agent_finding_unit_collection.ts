import { TEST_PATH_SUFFIXES } from "src/constants";
import type { ViolationContract } from "src/reporting_protocols";
import type { TestPathSyntaxContract } from "src/shared_services_protocols";
import type {
	AgentFindingUnit,
	AgentFindingUnitCollectionContract,
	AgentPackageHistoryContract,
	AgentPackageOwnershipContract,
	AgentPackageUnitBuildRequest,
} from "src/task_selection_types";
import { TestPathSyntax } from "src/test_path_syntax";
import { TestPathKind } from "src/types";

/** Responsibilities: _unit grouping_, _unit assignment order_. **/
export class AgentFindingUnitCollection implements AgentFindingUnitCollectionContract {
	private readonly _ownership: AgentPackageOwnershipContract;
	private readonly _history: AgentPackageHistoryContract;
	private readonly _test_path_syntax: TestPathSyntaxContract;

	/** Responsibilities: _production violation selection_. **/
	private counted_violations(grouped_findings: readonly ViolationContract[]): ViolationContract[] {
		const counted: ViolationContract[] = [];
		for (const violation of grouped_findings) {
			if (this._test_path_syntax.classify(violation.file()).has(TestPathKind.TestFile)) {
				continue;
			}
			counted.push(violation);
		}
		return counted;
	}

	/** Responsibilities: _violation unit construction_. **/
	private materialize_unit(
		violations: readonly ViolationContract[],
		file: string,
	): AgentFindingUnit {
		const files = [file];
		const counted_violations = this.counted_violations(violations);
		return {
			files,
			violations,
			counted_violations,
			directories: this.directories(files),
		};
	}

	/** Responsibilities: _per-file unit collection_. **/
	private materialize_units(grouped_violations: ReadonlyMap<string, readonly ViolationContract[]>): AgentFindingUnit[] {
		const units: AgentFindingUnit[] = [];
		for (const [file, violations] of grouped_violations) {
			units.push(this.materialize_unit(violations, file));
		}
		return units;
	}

	/** Responsibilities: _ancestor directory paths_. **/
	private directories(files: readonly string[]): string[] {
		const directories = new Set<string>();
		for (const file of files) {
			const segments = file.split("/");
			for (let length = 2; length < segments.length; length += 1) {
				directories.add(segments.slice(0, length).join("/"));
			}
		}
		const ordered_directories = [...directories];
		ordered_directories.sort();
		return ordered_directories;
	}

	/** Responsibilities: _unit ordering dependencies_. **/
	public constructor(ownership: AgentPackageOwnershipContract, history: AgentPackageHistoryContract) {
		this._ownership = ownership;
		this._history = history;
		this._test_path_syntax = new TestPathSyntax(TEST_PATH_SUFFIXES);
	}

	/** Responsibilities: _unit order_. **/
	public stable_order(units: AgentFindingUnit[]): AgentFindingUnit[] {
		return units.sort((left, right) => this._ownership.compare_units(left, right));
	}

/** Responsibilities: _agent unit collection_. **/
	public units(request: AgentPackageUnitBuildRequest): AgentFindingUnit[] {
		const grouped_violations = new Map<string, ViolationContract[]>();
		for (const violation of request.violations) {
			const file = this._history.normalized_path(violation.file());
			let file_violations = grouped_violations.get(file);
			if (file_violations === undefined) {
				file_violations = [];
				grouped_violations.set(file, file_violations);
			}
			file_violations.push(violation);
		}
		return this.materialize_units(grouped_violations);
	}
}
