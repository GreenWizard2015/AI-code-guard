import { TaskViolationGroups } from "src/core/support/task/reporting/workspace/task_violation_groups";
import type { TaskFileSelection, TaskViolationVisibility } from "src/model_types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import type { TaskFileSelectorContract } from "src/task_protocols";
import type { TaskFileSelectionRequest } from "src/task_selection_types";

/** Responsibilities: _rule scope category_, _file order_. **/
export class TaskFileSelector implements TaskFileSelectorContract {
	private readonly _root: string;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _violation count aggregation_. **/
	private file_counts(violations: readonly ViolationContract[]): Map<string, number> {
		const counts = new Map<string, number>();
		for (const violation of violations) {
			const file = this._path_adapter.resolve(this._root, violation.file());
			const count = counts.get(file);
			if (count === undefined) {
				counts.set(file, 1);
				continue;
			}
			counts.set(file, count + 1);
		}
		return counts;
	}

	/** Responsibilities: _violation file ranking_. **/
	private ranked_files(violation_counts: ReadonlyMap<string, number>): string[] {
		const files = [...violation_counts.keys()];
		files.sort((left, right) => {
			const left_count = violation_counts.get(left) ?? 0;
			const right_count = violation_counts.get(right) ?? 0;
			const count_difference = right_count - left_count;
			if (count_difference !== 0) {
				return count_difference;
			}
			return left.localeCompare(right);
		});
		return files;
	}

	/** Responsibilities: _file selection_. **/
	private file_selection(
		files: string[],
		visible_violations: readonly ViolationContract[],
		visibility: TaskViolationVisibility,
	): TaskFileSelection {
		const selected_files = new Set(files);
		const selected_violations = visible_violations.filter((violation) => {
			return selected_files.has(this._path_adapter.resolve(this._root, violation.file()));
		});
		return { files, violations: selected_violations, visibility };
	}

	/** Responsibilities: _all diagnostic files_. **/
	private all_file_selection(violations: readonly ViolationContract[]): TaskFileSelection {
		const file_groups = new TaskViolationGroups(this._root, violations, this._path_adapter);
		const visibility = file_groups.analyze_visibility();
		const visible_violations = visibility.visible;
		const file_counts = this.file_counts(visible_violations);
		const ordered_files = this.ranked_files(file_counts);
		return this.file_selection(ordered_files, visible_violations, visibility);
	}

	/** Responsibilities: _workspace root_. **/
	public constructor(root: string, path_adapter: NodePathAdapterProtocol) {
		this._root = root;
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _task file selection_. **/
	public select(request: TaskFileSelectionRequest): TaskFileSelection {
		const selection = this.all_file_selection(request.violations);
		const selected_files = selection.files.slice(0, request.batch_size);
		return this.file_selection(selected_files, selection.violations, selection.visibility);
	}
}
