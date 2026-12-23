import { describe, expect, test } from "@jest/globals";
import { RULE_DATA_BY_ID } from "constants/constants";
import { TaskFileSelector } from "src/core/support/task/reporting/workspace/task_selection/task_file_selector";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import { NodePathAdapter } from "src/node_path_adapter";
import { RuleParameters } from "src/rule_parameters";
import { RuleParameterName } from "src/types";

/** Responsibilities: _task file selector grouping tests_. **/
describe("transformation batch grouping", () => {
	test("resolves catalog entries through the dedicated registry", () => {
		const rule_id = "typescript-console-in-test";
		const rule_data = RULE_DATA_BY_ID.get(rule_id);
		let rule_scope_category = "file";
		if (rule_data !== undefined) {
			rule_scope_category = rule_data.scope_category;
		}
		const rule = new DiagnosticRule(rule_id);
		const violation = rule.violation("tests/console.test.ts", 1);
		const selector = new TaskFileSelector("/project", new NodePathAdapter());
		const selection = selector.select({
			violations: [violation],
			batch_size: 1,
		});

		expect({
			registered_rule: RULE_DATA_BY_ID.has(rule_id),
			registry_scope_category: rule_scope_category,
			violation_scope_category: violation.scope_category(),
			selected_files: selection.files,
		}).toEqual({
			registered_rule: true,
			registry_scope_category: "file",
			violation_scope_category: "file",
			selected_files: ["/project/tests/console.test.ts"],
		});
	});

	test("selects every visible file regardless of category", () => {
		const selector = new TaskFileSelector("/project", new NodePathAdapter());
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
		const all = selector.select({ violations, batch_size: 10 });

		expect({
			all_files: {
				directory: all.files[0],
				first_class_directory: all.files[1],
				second_class_directory: all.files[2],
				count: all.files.length,
			},
		}).toEqual({
			all_files: {
				directory: "/project/a-directory",
				first_class_directory: "/project/b-class-directory",
				second_class_directory: "/project/c-class-directory",
				count: 3,
			},
		});
	});

	test("ranks directory diagnostics above local naming", () => {
		const naming_rule = new DiagnosticRule("method-set-name");
		const directory_rule = new DiagnosticRule("directory-max-size");
		const class_directory_rule = new DiagnosticRule("directory-class-max-size");
		const directory_parameters = new RuleParameters(
			new Map<RuleParameterName, string>([
				[RuleParameterName.Count, "501"],
				[RuleParameterName.Size, "501"],
			]),
		);
		const class_directory_parameters = new RuleParameters(
			new Map<RuleParameterName, string>([
				[RuleParameterName.Count, "501"],
				[RuleParameterName.Size, "501"],
			]),
		);
		const directory_split = directory_rule.parameterized_violation("directory", 1, directory_parameters);
		const class_split = class_directory_rule.parameterized_violation("class-directory", 1, class_directory_parameters);
		const naming = naming_rule.violation("name.ts", 1);
		expect({
			directory_scope_category: directory_split.scope_category(),
			class_directory_scope_category: class_split.scope_category(),
			naming_scope_category: naming.scope_category(),
		}).toEqual({
			directory_scope_category: "folder",
			class_directory_scope_category: "folder",
			naming_scope_category: "project",
		});
	});

	test("retains module placement and naming categories as metadata", () => {
		const placement_rule_id = "module-placement";
		const naming_rule = new DiagnosticRule("method-set-name");
		const naming = naming_rule.violation("name.ts", 1);
		const placement_data = RULE_DATA_BY_ID.get(placement_rule_id);
		let placement_scope_category = "file";
		if (placement_data !== undefined) {
			placement_scope_category = placement_data.scope_category;
		}
		const scope_categories = [placement_scope_category, naming.scope_category()];
		expect({ registered: placement_data !== undefined, scope_categories }).toEqual({
			registered: true,
			scope_categories: ["folder", "project"],
		});
	});

	test.each([
		["directory-max-size", "directory"],
		["directory-class-max-size", "class-directory"],
	])("selects a visible %s finding regardless of category", (directory_rule_id, directory) => {
		const selector = new TaskFileSelector("/project", new NodePathAdapter());
		const naming_rule = new DiagnosticRule("method-set-name");
		const directory_rule = new DiagnosticRule(directory_rule_id);
		const directory_parameters = new RuleParameters(
			new Map<RuleParameterName, string>([
				[RuleParameterName.Count, "501"],
				[RuleParameterName.Size, "501"],
			]),
		);
		const directory_split = directory_rule.parameterized_violation(directory, 1, directory_parameters);
		const naming = naming_rule.violation("name.ts", 1);
		const selected = selector.select({
			violations: [naming, directory_split],
			batch_size: 1,
		});

		expect({
			files: selected.files,
			violations: selected.violations.map((violation) => violation.file()),
		}).toEqual({ files: [`/project/${directory}`], violations: [directory] });
	});

	test("selects visible findings from file and directory categories", () => {
		const selector = new TaskFileSelector("/project", new NodePathAdapter());
		const directory_rule = new DiagnosticRule("directory-max-size");
		const nested_directory_rule = new DiagnosticRule("directory-class-max-size");
		const file_rule = new DiagnosticRule("method-set-name");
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
		const nested_file = file_rule.violation("src/package/feature/item.ts", 1);
		const sibling_files = [file_rule.violation("src/peer/first.ts", 1), file_rule.violation("src/peer/second.ts", 1)];
		const selected = selector.select({
			violations: [parent, nested, nested_file, ...sibling_files],
			batch_size: 10,
		});

		const [package_directory, first_peer_file, second_peer_file] = selected.files;
		const [package_violation, first_peer_violation, second_peer_violation] = selected.violations.map((violation) =>
			violation.file(),
		);
		expect({
			selected_file_count: selected.files.length,
			selected_violation_count: selected.violations.length,
			package_directory,
			first_peer_file,
			second_peer_file,
			package_violation,
			first_peer_violation,
			second_peer_violation,
		}).toEqual({
			selected_file_count: 3,
			selected_violation_count: 3,
			package_directory: "/project/src/package",
			first_peer_file: "/project/src/peer/first.ts",
			second_peer_file: "/project/src/peer/second.ts",
			package_violation: "src/package",
			first_peer_violation: "src/peer/first.ts",
			second_peer_violation: "src/peer/second.ts",
		});
	});
});
