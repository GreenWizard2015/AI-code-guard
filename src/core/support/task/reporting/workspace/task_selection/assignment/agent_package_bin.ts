import { MathAdapter } from "src/core/math_adapter";
import type {
	AgentFindingUnit,
	AgentPackageBinChange,
	AgentPackageBinContract,
	AgentPackageBinEvaluation,
	AgentPackageBinEvaluationRequest,
} from "src/task_selection_types";

/** Responsibilities: _package membership_, _scope distribution_, _file capacity_. **/
export class AgentPackageBin implements AgentPackageBinContract {
	private readonly _number: number;
	private readonly _units: AgentFindingUnit[];
	/** Responsibilities: _package file distribution_. **/
	private file_balance_score(package_number: number, target_count: number, additional_count: number): number {
		const math_adapter = new MathAdapter();
		let next_count = this.file_count();
		if (package_number === this._number) {
			next_count += additional_count;
		}
		return ((next_count - target_count) / math_adapter.max(1, target_count)) ** 2;
	}

	/** Responsibilities: _new package files_. **/
	private additional_file_count(unit: AgentFindingUnit): number {
		const existing_files = new Set<string>();
		for (const assigned_unit of this._units) {
			for (const file of assigned_unit.files) {
				existing_files.add(file);
			}
		}
		let additional = 0;
		for (const file of unit.files) {
			if (!existing_files.has(file)) {
				additional += 1;
				existing_files.add(file);
			}
		}
		return additional;
	}

	/** Responsibilities: _package-bin initialization_. **/
	public constructor(package_number: number) {
		this._number = package_number;
		this._units = [];
	}

	/** Responsibilities: _package number access_. **/
	public package_number(): number {
		return this._number;
	}

	/** Responsibilities: _assigned units access_. **/
	public units(): readonly AgentFindingUnit[] {
		const units: AgentFindingUnit[] = [];
		for (const unit of this._units) {
			units.push(unit);
		}
		return units;
	}

	/** Responsibilities: _production findings total_. **/
	public finding_count(): number {
		let total = 0;
		for (const unit of this._units) {
			total += unit.counted_violations.length;
		}
		return total;
	}

	/** Responsibilities: _assigned file count_. **/
	public file_count(): number {
		const files = new Set<string>();
		for (const unit of this._units) {
			for (const file of unit.files) {
				files.add(file);
			}
		}
		return files.size;
	}

	/** Responsibilities: _search state signature_. **/
	public signature(): string {
		return `${this.file_count()}/${this.finding_count()}`;
	}

	/** Responsibilities: _candidate balance scoring_. **/
	public evaluate(request: AgentPackageBinEvaluationRequest): AgentPackageBinEvaluation {
		const incoming_file_count = this.additional_file_count(request.unit);
		const within_capacity = this.file_count() + incoming_file_count <= request.batch_size;
		const file_score = this.file_balance_score(request.package_number, request.target_file_count, incoming_file_count);
		return { within_capacity, balance_score: file_score };
	}

	/** Responsibilities: _package-bin reversible update_. **/
	public apply_change(change: AgentPackageBinChange): void {
		if (change.adding) {
			this._units.push(change.unit);
		} else {
			this._units.pop();
		}
	}
}
