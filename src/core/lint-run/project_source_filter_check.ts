import {
	FILTERED_ONLY_DIFFERENCE_KIND,
	TYPESCRIPT_SOURCE_EXTENSIONS,
	UNFILTERED_ONLY_DIFFERENCE_KIND,
} from "src/core/lint-run/constants";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import type {
	FilterCheckStateContract,
	FilterCheckStateValue,
	SourceFilterDiagnosticDifference,
} from "src/lint_execution_types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ViolationContract } from "src/reporting_protocols";

/** Responsibilities: _diagnostic difference analysis_, _source check state_. **/
export class ProjectSourceFilterCheck implements FilterCheckStateContract {
	private readonly _check_enabled: boolean;
	private readonly _filtered_violations: readonly ViolationContract[];
	private readonly _unfiltered_violations: readonly ViolationContract[];
	private readonly _files: readonly string[];
	private readonly _path_adapter: NodePathAdapterProtocol;
	/** Responsibilities: _diagnostic identity_. **/
	private diagnostic_key(violation: ViolationContract): string {
		const json_adapter = new NodeRuntimeAdapter();
		return json_adapter.encode([
			violation.file(),
			violation.line(),
			violation.rule_id(),
			violation.message(),
			violation.hint(),
			violation.scope_category(),
		]);
	}

	/** Responsibilities: _unmatched diagnostics_. **/
	private unmatched_diagnostics(
		violations: readonly ViolationContract[],
		comparison: readonly ViolationContract[],
	): ViolationContract[] {
		const comparison_counts = new Map<string, number>();
		for (const violation of comparison) {
			const key = this.diagnostic_key(violation);
			comparison_counts.set(key, (comparison_counts.get(key) ?? 0) + 1);
		}
		const unmatched: ViolationContract[] = [];
		for (const violation of violations) {
			const key = this.diagnostic_key(violation);
			const count = comparison_counts.get(key) ?? 0;
			if (count === 0) {
				unmatched.push(violation);
				continue;
			}
			comparison_counts.set(key, count - 1);
		}
		return unmatched;
	}

	/** Responsibilities: _TypeScript file count_. **/
	private typescript_file_count(files: readonly string[]): number {
		let count = 0;
		for (const file of files) {
			if (TYPESCRIPT_SOURCE_EXTENSIONS.has(this._path_adapter.extname(file))) {
				count += 1;
			}
		}
		return count;
	}

	/** Responsibilities: _diagnostic comparison_. **/
	private differences(): SourceFilterDiagnosticDifference[] {
		const filtered_only = this.unmatched_diagnostics(this._filtered_violations, this._unfiltered_violations).map(
			(violation) => ({
				kind: FILTERED_ONLY_DIFFERENCE_KIND,
				violation,
			}),
		);
		const unfiltered_only = this.unmatched_diagnostics(this._unfiltered_violations, this._filtered_violations).map(
			(violation) => ({
				kind: UNFILTERED_ONLY_DIFFERENCE_KIND,
				violation,
			}),
		);
		return [...filtered_only, ...unfiltered_only];
	}

	/** Responsibilities: _source state snapshot_. **/
	private state_snapshot(state: FilterCheckStateValue): FilterCheckStateValue {
		const differences = state.differences.map(
			(difference): SourceFilterDiagnosticDifference => ({
				kind: difference.kind,
				violation: difference.violation,
			}),
		);
		return { kind: state.kind, differences, files_checked: state.files_checked };
	}

	/** Responsibilities: _diagnostic comparison inputs_. **/
	public constructor(
		check_enabled: boolean,
		filtered_violations: readonly ViolationContract[],
		unfiltered_violations: readonly ViolationContract[],
		files: readonly string[],
		path_adapter: NodePathAdapterProtocol,
	) {
		this._check_enabled = check_enabled;
		this._filtered_violations = filtered_violations;
		this._unfiltered_violations = unfiltered_violations;
		this._files = files;
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _state snapshot_. **/
	public value(): FilterCheckStateValue {
		if (!this._check_enabled) {
			return { kind: "skipped", differences: [], files_checked: 0 };
		}
		const differences = this.differences();
		const files_checked = this.typescript_file_count(this._files);
		const state: FilterCheckStateValue = { kind: "completed", differences, files_checked };
		return this.state_snapshot(state);
	}
}
