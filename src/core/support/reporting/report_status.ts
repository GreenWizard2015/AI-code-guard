import type { ViolationCounts } from "src/model_types";
import type { ViolationContract } from "src/reporting_protocols";

/** Responsibilities: _summarize report counts_, _determine failure status_. **/
export class ReportStatus {
	private readonly _violations: readonly ViolationContract[];

	/** Responsibilities: _violations initialization_, _summary state initialization_. **/
	public constructor(violations: readonly ViolationContract[]) {
		this._violations = violations;
	}

	/** Responsibilities: _output formatting reporting summary_. **/
	public summary(): string {
		const counts = this.counts();
		const lines = [`Total issues: ${counts.total}.`, `Total files: ${counts.files}.`];
		return lines.join("\n");
	}

	/** Responsibilities: _exposure report counts_. **/
	public counts(): ViolationCounts {
		const files = new Set<string>();
		let total = 0;
		for (const violation of this._violations) {
			files.add(violation.file());
			total += 1;
		}
		return { files: files.size, total };
	}

	/** Responsibilities: _report failure presence_. **/
	public failed(): boolean {
		return this._violations.length > 0;
	}
}
