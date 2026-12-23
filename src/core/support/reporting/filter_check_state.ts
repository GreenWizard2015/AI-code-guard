import type {
	FilterCheckStateContract,
	FilterCheckStateValue,
	SourceFilterDiagnosticDifference,
} from "src/lint_execution_types";

/** Responsibilities: _source comparison state_, _snapshot ownership_. **/
export class FilterCheckState implements FilterCheckStateContract {
	private readonly _value: FilterCheckStateValue;

	/** Responsibilities: _source state initialization_. **/
	public constructor(value: FilterCheckStateValue) {
		const differences = value.differences.map(
			(difference): SourceFilterDiagnosticDifference => ({
				kind: difference.kind,
				violation: difference.violation,
			}),
		);
		this._value = {
			kind: value.kind,
			differences,
			files_checked: value.files_checked,
		};
	}

	/** Responsibilities: _source state snapshot_. **/
	public value(): FilterCheckStateValue {
		const differences = this._value.differences.map(
			(difference): SourceFilterDiagnosticDifference => ({
				kind: difference.kind,
				violation: difference.violation,
			}),
		);
		return {
			kind: this._value.kind,
			differences,
			files_checked: this._value.files_checked,
		};
	}
}
