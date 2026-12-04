import { describe, expect, test } from "@jest/globals";
import { RULE_DATA } from "src/constants";
import { TaskFileSelector } from "src/core/support/task/reporting/workspace/task_selection/task_file_selector";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import { RuleParameterName, RuleParameters } from "src/types";

describe("transformation batch grouping", () => {
	test("selects the requested file grouping policy", () => {
		const selector = new TaskFileSelector("/project");
		const directory_rule = new DiagnosticRule("directory-max-size");
		const class_directory_rule = new DiagnosticRule("directory-class-max-size");
		const violations = [
			directory_rule.parameterized_violation(
				"a-directory",
				1,
				new RuleParameters(
					new Map<RuleParameterName, string>([
						[RuleParameterName.Count, "501"],
						[RuleParameterName.Size, "501"],
					]),
				),
			),
			class_directory_rule.parameterized_violation(
				"b-class-directory",
				1,
				new RuleParameters(
					new Map<RuleParameterName, string>([
						[RuleParameterName.Count, "501"],
						[RuleParameterName.Size, "501"],
					]),
				),
			),
			class_directory_rule.parameterized_violation(
				"c-class-directory",
				1,
				new RuleParameters(
					new Map<RuleParameterName, string>([
						[RuleParameterName.Count, "501"],
						[RuleParameterName.Size, "501"],
					]),
				),
			),
		];
		const top_category = selector.select({ violations, mode: "top-category", batch_size: 10 });
		const all = selector.select({ violations, mode: "all", batch_size: 10 });

		expect({ top_category: top_category.files, all: all.files }).toEqual({
			top_category: ["/project/b-class-directory", "/project/c-class-directory"],
			all: ["/project/a-directory", "/project/b-class-directory", "/project/c-class-directory"],
		});
	});

	test("orders directory diagnostics above file placement and local naming", () => {
		const placement_rule_id = "module-placement";
		const selector = new TaskFileSelector("/project");
		const directory_rule = new DiagnosticRule("directory-max-size");
		const class_directory_rule = new DiagnosticRule("directory-class-max-size");
		const naming_rule = new DiagnosticRule("naming");
		const directory_split = directory_rule.parameterized_violation(
			"directory",
			1,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Count, "501"],
					[RuleParameterName.Size, "501"],
				]),
			),
		);
		const class_split = class_directory_rule.parameterized_violation(
			"class-directory",
			1,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Count, "501"],
					[RuleParameterName.Size, "501"],
				]),
			),
		);
		const naming = naming_rule.parameterized_violation(
			"name.ts",
			1,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Kind, "method"],
					[RuleParameterName.Name, "bad_name"],
					[RuleParameterName.WordCount, "7"],
				]),
			),
		);
		const directory_selected = selector.select({
			violations: [naming, directory_split],
			mode: "top-category",
			batch_size: 1,
		});
		const class_selected = selector.select({
			violations: [naming, class_split],
			mode: "top-category",
			batch_size: 1,
		});
		expect({
			priorities: [
				directory_split.priority(),
				class_split.priority(),
				RULE_DATA[placement_rule_id].priority,
				naming.priority(),
			],
			files: [directory_selected.files, class_selected.files],
		}).toEqual({ priorities: [8, 8, 7, 2], files: [["/project/directory"], ["/project/class-directory"]] });
	});

	test("select_top_category prefers directory findings over larger file categories", () => {
		const selector = new TaskFileSelector("/project");
		const directory_rule = new DiagnosticRule("directory-max-size");
		const nested_directory_rule = new DiagnosticRule("directory-class-max-size");
		const file_rule = new DiagnosticRule("file-max-size");
		const parent = directory_rule.parameterized_violation(
			"src/package",
			1,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Count, "501"],
					[RuleParameterName.Size, "501"],
				]),
			),
		);
		const nested = nested_directory_rule.parameterized_violation(
			"src/package/feature",
			1,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Count, "501"],
					[RuleParameterName.Size, "501"],
				]),
			),
		);
		const nested_file = file_rule.parameterized_violation(
			"src/package/feature/item.ts",
			1,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "501"]])),
		);
		const sibling_files = [
			file_rule.parameterized_violation(
				"src/peer/first.ts",
				1,
				new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "501"]])),
			),
			file_rule.parameterized_violation(
				"src/peer/second.ts",
				1,
				new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "501"]])),
			),
		];
		const selected = selector.select({
			violations: [parent, nested, nested_file, ...sibling_files],
			mode: "top-category",
			batch_size: 10,
		});

		expect({
			files: selected.files,
			violations: selected.violations.map((violation) => violation.file()),
		}).toEqual({
			files: ["/project/src/package"],
			violations: ["src/package"],
		});
	});
});
