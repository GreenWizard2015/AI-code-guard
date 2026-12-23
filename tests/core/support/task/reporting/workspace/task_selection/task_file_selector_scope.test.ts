import { describe, expect, test } from "@jest/globals";
import { RULE_DATA_BY_ID } from "constants/constants";
import { TaskFileSelector } from "src/core/support/task/reporting/workspace/task_selection/task_file_selector";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import { NodePathAdapter } from "src/node_path_adapter";
import { RuleParameters } from "src/rule_parameters";
import { RuleParameterName } from "src/types";
import { TaskFileSelectorScopeScenario } from "tests/core/support/task/reporting/workspace/task_selection/task_file_selector_scope_scenario";

describe("transformation rule scope categories", () => {
	test("class public-method metrics use project scope", () => {
		const rule_ids = ["class-method-count-info", "class-method-min-count", "class-method-max-count"];
		const violations = rule_ids.map((rule_id) => {
			const rule = new DiagnosticRule(rule_id);
			return rule.parameterized_violation(
				`${rule_id}.ts`,
				1,
				new RuleParameters(
					new Map<RuleParameterName, string>([
						[RuleParameterName.Visibility, "public"],
						[RuleParameterName.Count, "1"],
					]),
				),
			);
		});
		const selector = new TaskFileSelector("/project", new NodePathAdapter());
		const selected = selector.select({ violations, batch_size: 10 });
		const categories_by_rule = Object.fromEntries(
			violations.map((violation) => [violation.rule_id(), violation.scope_category()]),
		);

		expect({
			categories: categories_by_rule,
			selected_files: selected.files.join("\n"),
		}).toEqual({
			categories: {
				"class-method-count-info": "project",
				"class-method-min-count": "project",
				"class-method-max-count": "project",
			},
			selected_files:
				"/project/class-method-count-info.ts\n/project/class-method-max-count.ts\n/project/class-method-min-count.ts",
		});
	});
	test("classifies editorial and repeated literal findings by scope", () => {
		const rule_ids = ["non-english-source-text", "repeated-literal", "literal-constant-reuse"];
		const violations = rule_ids.map((rule_id) => {
			let parameters = new RuleParameters(new Map<RuleParameterName, string>());
			if (rule_id === "literal-constant-reuse") {
				parameters = new RuleParameters(
					new Map<RuleParameterName, string>([[RuleParameterName.Constant, "SHARED_MESSAGE"]]),
				);
			}
			const rule = new DiagnosticRule(rule_id);
			return rule.parameterized_violation("messages.ts", 1, parameters);
		});
		const scope_categories_by_rule = Object.fromEntries(
			violations.map((violation) => [violation.rule_id(), violation.scope_category()]),
		);

		expect(scope_categories_by_rule).toEqual({
			"non-english-source-text": "file",
			"repeated-literal": "file",
			"literal-constant-reuse": "file",
		});
	});

	test.each(["directory", "directory-class", "file", "class", "callable", "test", "typescript-jest"])(
		"selects by finding count and path for %s size findings",
		(prefix) => {
			const scenario = new TaskFileSelectorScopeScenario();
			const result = scenario.size_finding_selection(prefix);
			const selector = new TaskFileSelector("/project", new NodePathAdapter());
			const empty_selection = selector.select({
				violations: [],
				batch_size: 1,
			});
			expect(result.actual).toEqual({
				minimum_category: result.expected_minimum_category,
				maximum_category: result.expected_maximum_category,
				first: result.expected_first_file,
				next: "/project/a-large.ts",
			});
			expect(empty_selection.files.length).toBe(0);
		},
	);

	test("selects files by finding count and path, regardless of category", () => {
		const placement_rule_id = "module-placement";
		const placement_data = RULE_DATA_BY_ID.get(placement_rule_id);
		let placement = "file";
		if (placement_data !== undefined) {
			placement = placement_data.scope_category;
		}
		const selector = new TaskFileSelector("/project", new NodePathAdapter());
		const placement_rule = new DiagnosticRule("module-placement");
		const import_rule = new DiagnosticRule("missing-import");
		const file_size_rule = new DiagnosticRule("callable-max-size");
		const relocation = placement_rule.parameterized_violation(
			"module.ts",
			1,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Target, "module.ts"],
					[RuleParameterName.Members, "Module"],
					[RuleParameterName.Importers, "consumer.ts"],
					[RuleParameterName.PlacementMessage, "misplaced"],
					[RuleParameterName.Suggestions, "module/module.ts"],
					[RuleParameterName.Guidance, "move the module"],
				]),
			),
		);
		const import_error = import_rule.parameterized_violation(
			"consumer.ts",
			1,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Specifier, "./missing"]])),
		);
		const split_file = file_size_rule.parameterized_violation(
			"large.ts",
			1,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Callable, "large_method"]])),
		);
		const selected = selector.select({
			violations: [import_error, split_file, relocation],
			batch_size: 1,
		});
		expect({
			placement_rule_registered: placement_data !== undefined,
			placement_category: placement,
			selected_files: selected.files,
		}).toEqual({
			placement_rule_registered: true,
			placement_category: "folder",
			selected_files: ["/project/consumer.ts"],
		});
	});

	test("selects findings from every category", () => {
		const scenario = new TaskFileSelectorScopeScenario();
		const selector = new TaskFileSelector("/project", new NodePathAdapter());
		const empty_selection = selector.select({
			violations: [],
			batch_size: 1,
		});
		expect(scenario.first_category_selection()).toEqual({
			categories: {
				"small.ts": "file",
				"large-a.ts": "folder",
				"large-b.ts": "folder",
				"lower-a.ts": "file",
				"lower-b.ts": "file",
				"lower-c.ts": "file",
			},
			files:
				"/project/large-a.ts\n/project/large-b.ts\n/project/lower-a.ts\n/project/lower-b.ts\n/project/lower-c.ts\n/project/small.ts",
		});
		expect(empty_selection.files.length).toBe(0);
	});

	test("selects visible findings from every category", () => {
		const project_rule = new DiagnosticRule("relative-import");
		const project_finding = project_rule.parameterized_violation(
			"src/project.ts",
			1,
			new RuleParameters(new Map<RuleParameterName, string>()),
		);
		const folder_rule = new DiagnosticRule("module-placement");
		const folder_finding = folder_rule.parameterized_violation(
			"src/folder.ts",
			2,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Target, "a"],
					[RuleParameterName.Members, "A"],
					[RuleParameterName.Importers, "b"],
					[RuleParameterName.PlacementMessage, "move"],
					[RuleParameterName.Suggestions, "b.ts"],
					[RuleParameterName.Guidance, "move"],
				]),
			),
		);
		const file_rule = new DiagnosticRule("class-min-size");
		const file_finding = file_rule.parameterized_violation(
			"src/file.ts",
			3,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "1"]])),
		);
		const selector = new TaskFileSelector("/project", new NodePathAdapter());
		const selected = selector.select({
			violations: [file_finding, folder_finding, project_finding],
			batch_size: 10,
		});

		expect({
			files_by_path: {
				file: selected.files.includes("/project/src/file.ts"),
				folder: selected.files.includes("/project/src/folder.ts"),
				project: selected.files.includes("/project/src/project.ts"),
			},
			rules_by_id: {
				class_min_size: selected.violations.some((violation) => violation.rule_id() === "class-min-size"),
				module_placement: selected.violations.some((violation) => violation.rule_id() === "module-placement"),
				relative_import: selected.violations.some((violation) => violation.rule_id() === "relative-import"),
			},
			full_inventory: selected.visibility.visible.length,
		}).toEqual({
			files_by_path: { file: true, folder: true, project: true },
			rules_by_id: { class_min_size: true, module_placement: true, relative_import: true },
			full_inventory: 3,
		});
	});

	test("emits findings from each selected file", () => {
		const class_minimum = new DiagnosticRule("class-min-size");
		const callable_maximum = new DiagnosticRule("callable-max-size");
		const class_finding = class_minimum.parameterized_violation(
			"a-class.ts",
			1,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "1"]])),
		);
		const callable_finding = callable_maximum.parameterized_violation(
			"b-callable.ts",
			1,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Callable, "method"]])),
		);
		const selector = new TaskFileSelector("/project", new NodePathAdapter());
		const selected = selector.select({
			violations: [class_finding, callable_finding],
			batch_size: 10,
		});

		expect({ files: selected.files.join("\n"), finding_count: selected.violations.length }).toEqual({
			files: "/project/a-class.ts\n/project/b-callable.ts",
			finding_count: 2,
		});
	});

	test("batch cap preserves every finding in its selected file", () => {
		const class_minimum = new DiagnosticRule("class-min-size");
		const callable_minimum = new DiagnosticRule("callable-min-size");
		const class_finding = class_minimum.parameterized_violation(
			"a-high.ts",
			1,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "1"]])),
		);
		const callable_finding = callable_minimum.parameterized_violation(
			"a-high.ts",
			2,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Callable, "method"]])),
		);
		const other_file_finding = class_minimum.parameterized_violation(
			"z-high.ts",
			1,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "1"]])),
		);
		const selector = new TaskFileSelector("/project", new NodePathAdapter());
		const selected = selector.select({
			violations: [class_finding, callable_finding, other_file_finding],
			batch_size: 1,
		});

		expect({
			files: selected.files.join("\n"),
			rules: selected.violations.map((violation) => violation.rule_id()).join("\n"),
		}).toEqual({
			files: "/project/a-high.ts",
			rules: "class-min-size\ncallable-min-size",
		});
	});
});
