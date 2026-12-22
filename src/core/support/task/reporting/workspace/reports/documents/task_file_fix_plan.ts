import { TASK_REPORT_DIRECTORY_SCOPE } from "src/rules/constants";
import { TaskViolationGroups } from "src/core/support/task/reporting/workspace/task_violation_groups";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type {
	TaskFilePlanPath,
	TaskFilePlanScopeCategory,
	TaskFilePlanScopeLabels,
	TaskFilePlanRowsContext,
} from "src/core/support/task/reporting/types";
import { TASK_FILE_PLAN_SCOPE_UNAVAILABLE } from "src/core/support/task/reporting/types";
import type {
	TaskFileFixPlanRow,
	TaskFileSelection,
	TaskViolationSuppression,
	TaskViolationVisibility,
} from "src/model_types";
import type { ViolationContract } from "src/reporting_protocols";

/** Responsibilities: _per-file scope plan_, _deferred diagnostic guidance_. **/
export class TaskFileFixPlan {
	private readonly _root: string;
	private readonly _violations: readonly ViolationContract[];
	private readonly _selection: TaskFileSelection;
	private readonly _visible_violations: readonly ViolationContract[];
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _rule name aggregation_. **/
	private rule_labels(
		violations: readonly ViolationContract[],
		selected_violations: ReadonlySet<ViolationContract>,
	): string {
		const rule_ids = new Set<string>();
		for (const violation of violations) {
			if (selected_violations.has(violation)) {
				rule_ids.add(violation.rule_id());
			}
		}
		const ordered_rule_ids = [...rule_ids];
		ordered_rule_ids.sort();
		const labels: string[] = [];
		for (const rule_id of ordered_rule_ids) {
			labels.push(`\`${rule_id}\``);
		}
		if (labels.length === 0) {
			return "—";
		}
		return labels.join(", ");
	}

	/** Responsibilities: _deferred rule counts_. **/
	private deferred_rule_names(
		violations: readonly ViolationContract[],
		selected_violations: ReadonlySet<ViolationContract>,
	): string {
		const groups = new TaskViolationGroups(this._root, violations, this._path_adapter);
		const counts = groups.unselected_rule_counts(selected_violations);
		const ordered_entries = [...counts.entries()];
		ordered_entries.sort(([left], [right]) => left.localeCompare(right));
		const labels: string[] = [];
		for (const [rule_id, count] of ordered_entries) {
			labels.push(`\`${rule_id}\` (${count})`);
		}
		if (labels.length === 0) {
			return "—";
		}
		return labels.join(", ");
	}

	/** Responsibilities: _suppression explanation_. **/
	private suppression_text(suppressions: readonly TaskViolationSuppression[]): string {
		const details: string[] = [];
		for (const suppression of suppressions) {
			let reason = "placement suppression";
			if (suppression.scope === TASK_REPORT_DIRECTORY_SCOPE) {
				reason = "directory suppression";
			}
			details.push(
				`${suppression.violation.rule_id()} (line ${suppression.violation.line()}), ${reason} at \`${suppression.suppressor_path}\``,
			);
		}
		details.sort();
		if (details.length === 0) {
			return "—";
		}
		return details.join("; ");
	}

	/** Responsibilities: _path batch classification_. **/
	private batch_status(path: string, visible_count: number, selected_paths: ReadonlySet<string>): string {
		if (selected_paths.has(path)) {
			return "In current batch";
		}
		if (visible_count > 0) {
			return "Deferred by batch cap";
		}
		return "Suppressed";
	}

	/** Responsibilities: _scope category labeling_. **/
	private scope_labels(path_plan: TaskFilePlanPath): TaskFilePlanScopeLabels {
		const category = path_plan.broadest_scope_category.value;
		if (category === TASK_FILE_PLAN_SCOPE_UNAVAILABLE) {
			return { scope_category: "—", in_batch_rules: "—", deferred_rules: "—" };
		}
		let deferred_rules: string;
		if (path_plan.selected_paths.has(path_plan.path)) {
			deferred_rules = this.deferred_rule_names(path_plan.visible, path_plan.selected_violations);
		} else {
			deferred_rules = "—";
		}
		return {
			scope_category: category,
			in_batch_rules: this.rule_labels(path_plan.visible, path_plan.selected_violations),
			deferred_rules,
		};
	}

	/** Responsibilities: _path row formatting_. **/
	private row(path_plan: TaskFilePlanPath): TaskFileFixPlanRow {
		const scope_labels = this.scope_labels(path_plan);
		return {
			path: path_plan.path,
			scope_category: scope_labels.scope_category,
			in_batch_rules: scope_labels.in_batch_rules,
			deferred_rules: scope_labels.deferred_rules,
			suppressed_diagnostics: this.suppression_text(path_plan.suppressed),
			batch_status: this.batch_status(path_plan.path, path_plan.visible.length, path_plan.selected_paths),
		};
	}

	/** Responsibilities: _path-specific repair rows_. **/
	private rows_for_paths(context: TaskFilePlanRowsContext): TaskFileFixPlanRow[] {
		const rows: TaskFileFixPlanRow[] = [];
		for (const path of context.ordered_paths) {
			rows.push(this.row(this.path_plan(context, path)));
		}
		return rows;
	}

	/** Responsibilities: _per-path row inputs_. **/
	private path_plan(context: TaskFilePlanRowsContext, path: string): TaskFilePlanPath {
		const scope_category = context.scope_categories.get(path);
		let broadest_scope_category: TaskFilePlanScopeCategory;
		if (scope_category === undefined) {
			broadest_scope_category = { value: TASK_FILE_PLAN_SCOPE_UNAVAILABLE };
		} else {
			broadest_scope_category = { value: scope_category };
		}
		return {
			path,
			visible: context.visible_by_path.get(path) ?? [],
			suppressed: context.suppressed_by_path.get(path) ?? [],
			broadest_scope_category,
			selected_paths: context.selected_paths,
			selected_violations: context.selected_violations,
		};
	}

	/** Responsibilities: _file fix plan initialization_. **/
	public constructor(
		root: string,
		violations: readonly ViolationContract[],
		selection: TaskFileSelection,
		path_adapter: NodePathAdapterProtocol,
	) {
		this._root = root;
		this._violations = violations;
		this._selection = selection;
		this._visible_violations = selection.visibility.visible;
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _diagnostic path count_. **/
	public path_count(): number {
		const groups = new TaskViolationGroups(this._root, this._violations, this._path_adapter);
		const path_groups = groups.violations_by_path();
		return path_groups.size;
	}

	/** Responsibilities: _deterministic per-path repair rows_. **/
	public rows(): TaskFileFixPlanRow[] {
		const visibility: TaskViolationVisibility = this._selection.visibility;
		const visible_groups = new TaskViolationGroups(this._root, visibility.visible, this._path_adapter);
		const all_groups = new TaskViolationGroups(this._root, this._violations, this._path_adapter);
		const ordered_paths = [...all_groups.violations_by_path().keys()];
		ordered_paths.sort((left, right) => left.localeCompare(right));
		const suppression_groups = new TaskViolationGroups(this._root, [], this._path_adapter);
		const context: TaskFilePlanRowsContext = {
			ordered_paths,
			visible_by_path: visible_groups.violations_by_path(),
			suppressed_by_path: suppression_groups.suppressions_by_path(visibility.suppressed),
			scope_categories: visible_groups.path_scope_categories(),
			selected_paths: new Set(this._selection.files),
			selected_violations: new Set(this._selection.violations),
		};
		return this.rows_for_paths(context);
	}

	/** Responsibilities: _remaining visible diagnostic inventory_. **/
	public deferred_diagnostics(): ViolationContract[] {
		const selected = new Set(this._selection.violations);
		const deferred = this._visible_violations.filter((violation) => !selected.has(violation));
		deferred.sort((left, right) => {
			const file_order = left.file().localeCompare(right.file());
			if (file_order !== 0) {
				return file_order;
			}
			const line_order = left.line() - right.line();
			if (line_order !== 0) {
				return line_order;
			}
			return left.rule_id().localeCompare(right.rule_id());
		});
		return deferred;
	}
}
