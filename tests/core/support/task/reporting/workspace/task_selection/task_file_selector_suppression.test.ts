import { describe, expect, test } from "@jest/globals";
import { TaskFileSelector } from "src/core/support/task/reporting/workspace/task_selection/task_file_selector";
import { TaskViolationGroups } from "src/core/support/task/reporting/workspace/task_violation_groups";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import { NodePathAdapter } from "src/node_path_adapter";
import { RuleParameters } from "src/rule_parameters";
import { RuleParameterName } from "src/types";

describe("transformation diagnostic suppression", () => {
	test("keeps directory findings and suppresses every other descendant finding", () => {
		const selector = new TaskFileSelector("/project", new NodePathAdapter());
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
		const deep_nested = nested_directory_rule.parameterized_violation(
			"src/package/feature/deep",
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
		const deep_nested_file = file_rule.parameterized_violation(
			"src/package/feature/deep/item.ts",
			1,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "501"]])),
		);
		const sibling_file = file_rule.parameterized_violation(
			"src/peer/peer.ts",
			1,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "501"]])),
		);
		const violations = [parent, nested, deep_nested, nested_file, deep_nested_file, sibling_file];
		const all = selector.select({ violations, batch_size: 10 });

		expect({
			all_files: all.files,
			all_violations: all.violations.map((violation) => `${violation.file()}:${violation.rule_id()}`),
		}).toEqual({
			all_files: ["/project/src/package", "/project/src/peer/peer.ts"],
			all_violations: ["src/package:directory-max-size", "src/peer/peer.ts:file-max-size"],
		});
	});

	test("suppresses every diagnostic beneath state directories", () => {
		const selector = new TaskFileSelector("/project", new NodePathAdapter());
		const state_directory_rule = new DiagnosticRule("ai-code-guard-directory-ignored");
		const file_rule = new DiagnosticRule("file-max-size");
		const placement_rule = new DiagnosticRule("module-placement");
		const state_directory = state_directory_rule.violation(".ai-code-guard", 1);
		const state_file = file_rule.parameterized_violation(
			".ai-code-guard/cache/report.md",
			1,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "501"]])),
		);
		const sibling_placement = placement_rule.parameterized_violation(
			"src/peer.ts",
			1,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Target, "Peer"],
					[RuleParameterName.Members, "Peer"],
					[RuleParameterName.Importers, "src/consumer.ts"],
					[RuleParameterName.PlacementMessage, "misplaced"],
					[RuleParameterName.Suggestions, "src/peer/peer.ts"],
					[RuleParameterName.Guidance, "move it"],
				]),
			),
		);
		const selected = selector.select({
			violations: [state_directory, state_file, sibling_placement],
			batch_size: 10,
		});

		expect({
			files: selected.files,
			violations: selected.violations.map((violation) => `${violation.file()}:${violation.rule_id()}`),
		}).toEqual({
			files: ["/project/.ai-code-guard", "/project/src/peer.ts"],
			violations: [".ai-code-guard:ai-code-guard-directory-ignored", "src/peer.ts:module-placement"],
		});
	});

	test("applies placement visibility before selecting across categories", () => {
		const selector = new TaskFileSelector("/project", new NodePathAdapter());
		const placement_rule = new DiagnosticRule("module-placement");
		const function_placement_rule = new DiagnosticRule("free-function-outside-entry-point");
		const size_rule = new DiagnosticRule("file-max-size");
		const naming_rule = new DiagnosticRule("naming");
		const placement = placement_rule.parameterized_violation(
			"src/module.ts",
			1,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Target, "Module"],
					[RuleParameterName.Members, "Module"],
					[RuleParameterName.Importers, "src/consumer.ts"],
					[RuleParameterName.PlacementMessage, "misplaced"],
					[RuleParameterName.Suggestions, "src/module/module.ts"],
					[RuleParameterName.Guidance, "move it"],
				]),
			),
		);
		const function_placement = function_placement_rule.parameterized_violation(
			"src/module.ts",
			2,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Extension, "ts"]])),
		);
		const size = size_rule.parameterized_violation(
			"src/module.ts",
			3,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "501"]])),
		);
		const naming = naming_rule.parameterized_violation(
			"src/module.ts",
			4,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Kind, "class"],
					[RuleParameterName.Name, "bad_name"],
					[RuleParameterName.WordCount, "7"],
				]),
			),
		);
		const violations = [placement, function_placement, size, naming];
		const selected = selector.select({ violations, batch_size: 10 });

		expect({
			files: selected.files,
			violations: selected.violations.map((violation) => violation.rule_id()),
		}).toEqual({
			files: ["/project/src/module.ts"],
			violations: ["module-placement", "free-function-outside-entry-point"],
		});
	});

	test("file name diagnostics suppress same-file implementation findings", () => {
		const selector = new TaskFileSelector("/project", new NodePathAdapter());
		const file_name_rule = new DiagnosticRule("single-class-file-name");
		const content_rule = new DiagnosticRule("file-max-size");
		const file_name = file_name_rule.parameterized_violation(
			"src/wrong.ts",
			1,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.ExpectedName, "right.ts"]])),
		);
		const content = content_rule.parameterized_violation(
			"src/wrong.ts",
			2,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "501"]])),
		);
		const selected = selector.select({ violations: [file_name, content], batch_size: 2 });

		expect(selected.violations.map((violation) => violation.rule_id())).toEqual(["single-class-file-name"]);
	});

	test("unclassified directory diagnostics do not create directory scopes", () => {
		const naming_rule = new DiagnosticRule("naming");
		const file_rule = new DiagnosticRule("file-max-size");
		const unclassified_directory_path = naming_rule.parameterized_violation(
			"src/package",
			1,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Kind, "class"],
					[RuleParameterName.Name, "bad_name"],
					[RuleParameterName.WordCount, "7"],
				]),
			),
		);
		const descendant_file = file_rule.parameterized_violation(
			"src/package/child.ts",
			1,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "501"]])),
		);
		const violations = [unclassified_directory_path, descendant_file];
		const violation_groups = new TaskViolationGroups("/project", violations, new NodePathAdapter());
		const visible = violation_groups.analyze_visibility().visible;

		expect({
			count: visible.length,
			rule_ids: visible.map((violation) => violation.rule_id()).join("\n"),
		}).toEqual({ count: 2, rule_ids: "naming\nfile-max-size" });
	});

	test("unclassified file diagnostics do not create file-placement scopes", () => {
		const naming_rule = new DiagnosticRule("naming");
		const file_rule = new DiagnosticRule("file-max-size");
		const unclassified_file_path = naming_rule.parameterized_violation(
			"src/module.ts",
			2,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Kind, "class"],
					[RuleParameterName.Name, "bad_name"],
					[RuleParameterName.WordCount, "7"],
				]),
			),
		);
		const same_file_diagnostic = file_rule.parameterized_violation(
			"src/module.ts",
			3,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "501"]])),
		);
		const violation_groups = new TaskViolationGroups(
			"/project",
			[unclassified_file_path, same_file_diagnostic],
			new NodePathAdapter(),
		);
		const visible = violation_groups.analyze_visibility().visible;

		expect({
			count: visible.length,
			rule_ids: visible.map((violation) => violation.rule_id()).join("\n"),
		}).toEqual({ count: 2, rule_ids: "naming\nfile-max-size" });
	});

	test("canonicalizes absolute dot segments for grouping and placement suppression", () => {
		const root = "/project";
		const placement_rule = new DiagnosticRule("module-placement");
		const size_rule = new DiagnosticRule("file-max-size");
		const selector = new TaskFileSelector(root, new NodePathAdapter());
		const placement = placement_rule.parameterized_violation(
			"/project/src/../src/module.ts",
			1,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Target, "Module"],
					[RuleParameterName.Members, "Module"],
					[RuleParameterName.Importers, "src/consumer.ts"],
					[RuleParameterName.PlacementMessage, "misplaced"],
					[RuleParameterName.Suggestions, "src/module/module.ts"],
					[RuleParameterName.Guidance, "move it"],
				]),
			),
		);
		const size = size_rule.parameterized_violation(
			"/project/src/module.ts",
			2,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "501"]])),
		);
		const groups = new TaskViolationGroups(root, [placement, size], new NodePathAdapter());
		const selected = selector.select({ violations: [placement, size], batch_size: 10 });

		expect({
			visible: groups.analyze_visibility().visible.map((violation) => violation.rule_id()),
			group_count: groups.violations_by_path().size,
			files: selected.files,
			selected_rules: selected.violations.map((violation) => violation.rule_id()),
		}).toEqual({
			visible: ["module-placement"],
			group_count: 1,
			files: ["/project/src/module.ts"],
			selected_rules: ["module-placement"],
		});
	});
});
