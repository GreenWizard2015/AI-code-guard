import { describe, expect, test } from "@jest/globals";
import { RULE_DATA } from "src/constants";
import { TaskFileSelector } from "src/core/support/task/reporting/workspace/task_selection/task_file_selector";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import { RuleParameterName, RuleParameters } from "src/types";

describe("transformation rule priority", () => {
	test("keeps editorial source text at zero and repeated literals at style priority", () => {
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

		expect(violations.map((violation) => [violation.rule_id(), violation.priority()])).toEqual([
			["non-english-source-text", 0],
			["repeated-literal", 2],
			["literal-constant-reuse", 0],
		]);
	});

	test.each(["directory", "directory-class", "file", "class", "callable", "test", "typescript-jest"])(
		"handles %s minimum size before splitting oversized units",
		(prefix) => {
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
			const selector = new TaskFileSelector("/project");
			const first = selector.select({ violations: [large, large, small], mode: "top-category", batch_size: 1 });
			const next = selector.select({ violations: [large, large], mode: "top-category", batch_size: 1 });
			expect({
				priorities: [small.priority(), large.priority()],
				first: first.files,
				next: next.files,
			}).toEqual({
				priorities: prefix.startsWith("directory") ? [8, 8] : [3, 3],
				first: ["/project/a-large.ts"],
				next: ["/project/a-large.ts"],
			});
		},
	);

	test("places modules before resolving imports and splitting files", () => {
		const placement_rule_id = "module-placement";
		const placement = RULE_DATA[placement_rule_id].priority;
		const selector = new TaskFileSelector("/project");
		const placement_rule = new DiagnosticRule("module-placement");
		const import_rule = new DiagnosticRule("missing-import");
		const file_size_rule = new DiagnosticRule("file-max-size");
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
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "501"]])),
		);
		const selected = selector.select({
			violations: [import_error, split_file, relocation],
			mode: "top-category",
			batch_size: 1,
		});
		expect({
			placement_priority: placement,
			selected_files: selected.files,
		}).toEqual({ placement_priority: 7, selected_files: ["/project/module.ts"] });
	});

	test("selects the largest rule group within the highest priority", () => {
		const small_rule = new DiagnosticRule("class-min-size");
		const large_rule = new DiagnosticRule("module-placement");
		const lower_priority_rule = new DiagnosticRule("callable-max-size");
		const small = small_rule.parameterized_violation(
			"small.ts",
			1,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "1"]])),
		);
		const large = [
			large_rule.parameterized_violation(
				"large-a.ts",
				1,
				new RuleParameters(
					new Map<RuleParameterName, string>([
						[RuleParameterName.Target, "A"],
						[RuleParameterName.Members, "A"],
						[RuleParameterName.Importers, "consumer.ts"],
						[RuleParameterName.PlacementMessage, "misplaced"],
						[RuleParameterName.Suggestions, "a.ts"],
						[RuleParameterName.Guidance, "move it"],
					]),
				),
			),
			large_rule.parameterized_violation(
				"large-b.ts",
				1,
				new RuleParameters(
					new Map<RuleParameterName, string>([
						[RuleParameterName.Target, "B"],
						[RuleParameterName.Members, "B"],
						[RuleParameterName.Importers, "consumer.ts"],
						[RuleParameterName.PlacementMessage, "misplaced"],
						[RuleParameterName.Suggestions, "b.ts"],
						[RuleParameterName.Guidance, "move it"],
					]),
				),
			),
		];
		const lower_priority = [
			lower_priority_rule.parameterized_violation(
				"lower-a.ts",
				1,
				new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Callable, "method"]])),
			),
			lower_priority_rule.parameterized_violation(
				"lower-b.ts",
				1,
				new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Callable, "method"]])),
			),
			lower_priority_rule.parameterized_violation(
				"lower-c.ts",
				1,
				new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Callable, "method"]])),
			),
		];
		const selector = new TaskFileSelector("/project");
		const result = selector.select({
			violations: [small, ...large, ...lower_priority],
			mode: "top-category",
			batch_size: 10,
		});
		expect({
			priorities: [
				small.priority(),
				large.map((item) => item.priority()),
				lower_priority.map((item) => item.priority()),
			],
			files: result.files,
		}).toEqual({
			priorities: [3, [7, 7], [3, 3, 3]],
			files: ["/project/large-a.ts", "/project/large-b.ts"],
		});
	});

	test("selects files by priority and emits every finding in each selected file", () => {
		const class_minimum = new DiagnosticRule("class-min-size");
		const callable_minimum = new DiagnosticRule("callable-min-size");
		const callable_maximum = new DiagnosticRule("callable-max-size");
		const naming = new DiagnosticRule("naming");
		const class_high = class_minimum.parameterized_violation(
			"a-high.ts",
			1,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "1"]])),
		);
		const callable_high = callable_minimum.parameterized_violation(
			"a-high.ts",
			2,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Callable, "method"]])),
		);
		const naming_lower = naming.parameterized_violation(
			"a-high.ts",
			3,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Kind, "class"],
					[RuleParameterName.Name, "bad_name"],
					[RuleParameterName.WordCount, "7"],
				]),
			),
		);
		const other_class_high = class_minimum.parameterized_violation(
			"z-high.ts",
			1,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "1"]])),
		);
		const callable_lower = callable_maximum.parameterized_violation(
			"m-lower.ts",
			1,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Callable, "method"]])),
		);
		const violations = [class_high, callable_high, naming_lower, other_class_high, callable_lower];
		const selector = new TaskFileSelector("/project");
		const complete = selector.select({ violations, mode: "all", batch_size: 10 });
		const capped = selector.select({ violations, mode: "all", batch_size: 1 });

		expect({
			priorities: [class_high.priority(), callable_high.priority(), naming_lower.priority(), callable_lower.priority()],
			files: complete.files,
			selected: complete.violations.map((violation) => `${violation.file()}:${violation.rule_id()}`),
			capped_files: capped.files,
			capped_rules: capped.violations.map((violation) => violation.rule_id()),
		}).toEqual({
			priorities: [3, 3, 2, 3],
			files: ["/project/a-high.ts", "/project/m-lower.ts", "/project/z-high.ts"],
			selected: [
				"a-high.ts:class-min-size",
				"a-high.ts:callable-min-size",
				"a-high.ts:naming",
				"z-high.ts:class-min-size",
				"m-lower.ts:callable-max-size",
			],
			capped_files: ["/project/a-high.ts"],
			capped_rules: ["class-min-size", "callable-min-size", "naming"],
		});
	});
});
