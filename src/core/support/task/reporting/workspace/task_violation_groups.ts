import { RULE_DATA_BY_ID } from "constants/constants";
import type { TaskScopedViolationPath, TaskViolationVisibilityQuery } from "src/core/support/task/reporting/types";
import { TaskViolationPath } from "src/core/support/task/reporting/workspace/task_violation_path";
import type { TaskReportDiagnosticScope } from "src/model/types";
import type { RuleScopeCategory } from "src/model/types";
import type { TaskViolationSuppression, TaskViolationVisibility } from "src/model_types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TaskViolationPathContract, ViolationContract } from "src/reporting_protocols";
import {
	TASK_REPORT_DIRECTORY_SCOPE,
	TASK_REPORT_FILE_PLACEMENT_SCOPE,
	UNCLASSIFIED_TASK_REPORT_SCOPE,
} from "src/rules/constants";

/** Responsibilities: _violation selection_, _violation suppression_, _rule grouping_. **/
export class TaskViolationGroups {
	private readonly _root: string;
	private readonly _violations: readonly ViolationContract[];
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _scope_category_order: readonly RuleScopeCategory[];

	/** Responsibilities: _broadest scope selection_. **/
	private broader_scope_category(left: RuleScopeCategory, right: RuleScopeCategory): RuleScopeCategory {
		if (this._scope_category_order.indexOf(right) < this._scope_category_order.indexOf(left)) {
			return right;
		}
		return left;
	}

	/** Responsibilities: _report diagnostic scope_. **/
	private report_scope(rule_id: string): TaskReportDiagnosticScope {
		const rule_data = RULE_DATA_BY_ID.get(rule_id);
		if (rule_data === undefined || rule_data.task_report_scope === undefined) {
			return UNCLASSIFIED_TASK_REPORT_SCOPE;
		}
		return rule_data.task_report_scope;
	}

	/** Responsibilities: _scope-specific path collection_. **/
	private scoped_paths(scope: TaskReportDiagnosticScope): TaskScopedViolationPath[] {
		const paths: TaskScopedViolationPath[] = [];
		for (const violation of this._violations) {
			if (this.report_scope(violation.rule_id()) === scope) {
				const file = violation.file();
				const path = new TaskViolationPath(this._root, file, this._path_adapter);
				paths.push({ path, absolute_path: this._path_adapter.resolve(this._root, file) });
			}
		}
		return paths;
	}

	/** Responsibilities: _directory descendant suppression_. **/
	private directory_suppressions(
		path: TaskViolationPathContract,
		directories: readonly TaskScopedViolationPath[],
		violation: ViolationContract,
	): TaskViolationSuppression[] {
		for (const directory of directories) {
			if (path.descendant_of(directory.path)) {
				return [
					{
						violation,
						scope: TASK_REPORT_DIRECTORY_SCOPE,
						suppressor_path: directory.absolute_path,
					},
				];
			}
		}
		return [];
	}

	/** Responsibilities: _same-file placement suppression_. **/
	private placement_suppressions(
		path: TaskViolationPathContract,
		placement_paths: readonly TaskScopedViolationPath[],
		violation: ViolationContract,
	): TaskViolationSuppression[] {
		if (this.report_scope(violation.rule_id()) === TASK_REPORT_FILE_PLACEMENT_SCOPE) {
			return [];
		}
		for (const placement_path of placement_paths) {
			if (path.same_file_as(placement_path.path)) {
				return [
					{
						violation,
						scope: TASK_REPORT_FILE_PLACEMENT_SCOPE,
						suppressor_path: placement_path.absolute_path,
					},
				];
			}
		}
		return [];
	}

	/** Responsibilities: _per-violation visibility_. **/
	private visibility_for_violation(query: TaskViolationVisibilityQuery): TaskViolationVisibility {
		const { violation, directory_paths, placement_paths } = query;
		const path = new TaskViolationPath(this._root, violation.file(), this._path_adapter);
		const directory_suppressions = this.directory_suppressions(path, directory_paths, violation);
		if (directory_suppressions.length > 0) {
			return { visible: [], suppressed: directory_suppressions };
		}
		const placement_suppressions = this.placement_suppressions(path, placement_paths, violation);
		if (placement_suppressions.length > 0) {
			return { visible: [], suppressed: placement_suppressions };
		}
		return { visible: [violation], suppressed: [] };
	}

	/** Responsibilities: _task violation grouping initialization_. **/
	public constructor(root: string, violations: readonly ViolationContract[], path_adapter: NodePathAdapterProtocol) {
		this._root = root;
		this._violations = violations;
		this._path_adapter = path_adapter;
		this._scope_category_order = ["project", "folder", "file"];
	}

	/** Responsibilities: _task report diagnostic suppression_. **/
	public analyze_visibility(): TaskViolationVisibility {
		const directory_paths = this.scoped_paths(TASK_REPORT_DIRECTORY_SCOPE);
		const placement_paths = this.scoped_paths(TASK_REPORT_FILE_PLACEMENT_SCOPE);
		const visible: ViolationContract[] = [];
		const suppressed: TaskViolationSuppression[] = [];
		for (const violation of this._violations) {
			const visibility = this.visibility_for_violation({ violation, directory_paths, placement_paths });
			visible.push(...visibility.visible);
			suppressed.push(...visibility.suppressed);
		}
		return { visible, suppressed };
	}

	/** Responsibilities: _path scope aggregation_. **/
	public path_scope_categories(): Map<string, RuleScopeCategory> {
		const categories = new Map<string, RuleScopeCategory>();
		for (const violation of this._violations) {
			const path = this._path_adapter.resolve(this._root, violation.file());
			const category = violation.scope_category();
			const existing = categories.get(path);
			if (existing === undefined) {
				categories.set(path, category);
				continue;
			}
			categories.set(path, this.broader_scope_category(existing, category));
		}
		return categories;
	}

	/** Responsibilities: _violations grouped by path_. **/
	public violations_by_path(): Map<string, ViolationContract[]> {
		const groups = new Map<string, ViolationContract[]>();
		for (const violation of this._violations) {
			const path = this._path_adapter.resolve(this._root, violation.file());
			let group = groups.get(path);
			if (group === undefined) {
				group = [];
				groups.set(path, group);
			}
			group.push(violation);
		}
		return groups;
	}

	/** Responsibilities: _suppression path grouping_. **/
	public suppressions_by_path(
		suppressions: readonly TaskViolationSuppression[],
	): Map<string, TaskViolationSuppression[]> {
		const groups = new Map<string, TaskViolationSuppression[]>();
		for (const suppression of suppressions) {
			const path = this._path_adapter.resolve(this._root, suppression.violation.file());
			let group = groups.get(path);
			if (group === undefined) {
				group = [];
				groups.set(path, group);
			}
			group.push(suppression);
		}
		return groups;
	}

	/** Responsibilities: _unselected rule counts_. **/
	public unselected_rule_counts(selected_violations: ReadonlySet<ViolationContract>): Map<string, number> {
		const counts = new Map<string, number>();
		for (const violation of this._violations) {
			if (selected_violations.has(violation)) {
				continue;
			}
			const rule_id = violation.rule_id();
			const count = counts.get(rule_id);
			if (count === undefined) {
				counts.set(rule_id, 1);
				continue;
			}
			counts.set(rule_id, count + 1);
		}
		return counts;
	}
}
