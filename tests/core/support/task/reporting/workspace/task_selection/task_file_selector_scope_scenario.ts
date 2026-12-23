import { RULE_DATA_BY_ID } from "constants/constants";
import { TaskFileSelector } from "src/core/support/task/reporting/workspace/task_selection/task_file_selector";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import { NodePathAdapter } from "src/node_path_adapter";
import type { ViolationContract } from "src/reporting_protocols";
import { RuleParameters } from "src/rule_parameters";
import { RuleParameterName } from "src/types";

/** Responsibilities: _scope fixture data_, _file selection scenarios_. **/
export class TaskFileSelectorScopeScenario {
	/** Responsibilities: _placement violation construction_. **/
	private placement_violation(
		rule: DiagnosticRule,
		file: string,
		target: string,
		suggestion: string,
	): ViolationContract {
		return rule.parameterized_violation(
			file,
			1,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Target, target],
					[RuleParameterName.Members, target],
					[RuleParameterName.Importers, "consumer.ts"],
					[RuleParameterName.PlacementMessage, "misplaced"],
					[RuleParameterName.Suggestions, suggestion],
					[RuleParameterName.Guidance, "move it"],
				]),
			),
		);
	}

	/** Responsibilities: _size category fixture_. **/
	public size_finding_selection(prefix: string): {
		actual: {
			minimum_category: string;
			maximum_category: string;
			first: string;
			next: string;
		};
		expected_minimum_category: string;
		expected_maximum_category: string;
		expected_first_file: string;
	} {
		const minimum = new DiagnosticRule(`${prefix}-min-size`);
		const maximum = new DiagnosticRule(`${prefix}-max-size`);
		const small = minimum.parameterized_violation(
			"z-small.ts",
			1,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Count, "1"],
					[RuleParameterName.Size, "1"],
					[RuleParameterName.Callable, "method"],
				]),
			),
		);
		const large = maximum.parameterized_violation(
			"a-large.ts",
			1,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Count, "501"],
					[RuleParameterName.Size, "501"],
					[RuleParameterName.Callable, "method"],
				]),
			),
		);
		const selector = new TaskFileSelector("/project", new NodePathAdapter());
		const first = selector.select({ violations: [large, large, small], batch_size: 1 });
		const next = selector.select({ violations: [large, large], batch_size: 1 });
		const minimum_data = RULE_DATA_BY_ID.get(`${prefix}-min-size`);
		const maximum_data = RULE_DATA_BY_ID.get(`${prefix}-max-size`);
		let expected_minimum_category = "";
		let expected_maximum_category = "";
		if (minimum_data !== undefined) {
			expected_minimum_category = minimum_data.scope_category;
		}
		if (maximum_data !== undefined) {
			expected_maximum_category = maximum_data.scope_category;
		}
		const expected_first_file = "/project/a-large.ts";
		return {
			actual: {
				minimum_category: small.scope_category(),
				maximum_category: large.scope_category(),
				first: first.files.join("\n"),
				next: next.files.join("\n"),
			},
			expected_minimum_category,
			expected_maximum_category,
			expected_first_file,
		};
	}

	/** Responsibilities: _scope category fixture_. **/
	public first_category_selection(): {
		categories: {
			"small.ts": string;
			"large-a.ts": string;
			"large-b.ts": string;
			"lower-a.ts": string;
			"lower-b.ts": string;
			"lower-c.ts": string;
		};
		files: string;
	} {
		const small_rule = new DiagnosticRule("class-min-size");
		const large_rule = new DiagnosticRule("module-placement");
		const narrower_scope_rule = new DiagnosticRule("callable-max-size");
		const small = small_rule.parameterized_violation(
			"small.ts",
			1,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "1"]])),
		);
		const large = [
			this.placement_violation(large_rule, "large-a.ts", "A", "a.ts"),
			this.placement_violation(large_rule, "large-b.ts", "B", "b.ts"),
		];
		const narrower_scope = [
			narrower_scope_rule.parameterized_violation(
				"lower-a.ts",
				1,
				new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Callable, "method"]])),
			),
			narrower_scope_rule.parameterized_violation(
				"lower-b.ts",
				1,
				new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Callable, "method"]])),
			),
			narrower_scope_rule.parameterized_violation(
				"lower-c.ts",
				1,
				new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Callable, "method"]])),
			),
		];
		const all_violations = [small, ...large, ...narrower_scope];
		const selector = new TaskFileSelector("/project", new NodePathAdapter());
		const result = selector.select({ violations: all_violations, batch_size: 10 });
		const category_by_file = new Map(all_violations.map((item) => [item.file(), item.scope_category()]));
		const categories = {
			"small.ts": category_by_file.get("small.ts") ?? "",
			"large-a.ts": category_by_file.get("large-a.ts") ?? "",
			"large-b.ts": category_by_file.get("large-b.ts") ?? "",
			"lower-a.ts": category_by_file.get("lower-a.ts") ?? "",
			"lower-b.ts": category_by_file.get("lower-b.ts") ?? "",
			"lower-c.ts": category_by_file.get("lower-c.ts") ?? "",
		};
		const selected_files = new Map<string, number>();
		for (const file of result.files) {
			selected_files.set(file, (selected_files.get(file) ?? 0) + 1);
		}
		const selected_file_paths = [...selected_files.keys()];
		return { categories, files: selected_file_paths.join("\n") };
	}
}
