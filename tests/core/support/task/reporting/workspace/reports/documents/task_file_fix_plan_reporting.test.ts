import { beforeEach, describe, expect, test } from "@jest/globals";
import { TaskReporting } from "src/core/support/task/reporting/workspace/reports/documents/task_reporting";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import { RuleParameterName, RuleParameters } from "src/types";
import { TaskReportingMemoryFixture } from "tests/bridge/ts/core/support/task-reporting-memory-fixture";
import type { TaskReportingMemoryWorkspace } from "tests/bridge/ts/core/support/task-reporting-memory-workspace";

describe("task file fix plan reporting", () => {
	let fixture: TaskReportingMemoryWorkspace;
	let reporting: TaskReporting;
	const class_minimum = new DiagnosticRule("class-min-size");
	const callable_minimum = new DiagnosticRule("callable-min-size");
	const callable_maximum = new DiagnosticRule("callable-max-size");
	const directory_rule = new DiagnosticRule("directory-class-min-size");
	const placement_rule = new DiagnosticRule("module-placement");
	const naming = new DiagnosticRule("naming");
	const full_batch = { batch_size: 10, policy: "all" as const, skip_review: false };

	beforeEach(() => {
		const fixture_factory = new TaskReportingMemoryFixture();
		fixture = fixture_factory.create(
			new Map([
				["src/a.ts", "export class A {}\n"],
				["src/b.ts", "export const b = 1;\n"],
				["src/dir/child.ts", "export class Child {}\n"],
				["src/placed.ts", "export class Placed {}\n"],
			]),
		);
	});

	test("includes every rule for each selected file", () => {
		reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
		});
		reporting.format(
			[
				class_minimum.parameterized_violation(
					"src/a.ts",
					1,
					new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "1"]])),
				),
				callable_minimum.parameterized_violation(
					"src/a.ts",
					2,
					new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Callable, "method"]])),
				),
				naming.parameterized_violation(
					"src/a.ts",
					3,
					new RuleParameters(
						new Map<RuleParameterName, string>([
							[RuleParameterName.Kind, "class"],
							[RuleParameterName.Name, "bad_name"],
							[RuleParameterName.WordCount, "7"],
						]),
					),
				),
				callable_maximum.parameterized_violation(
					"src/b.ts",
					1,
					new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Callable, "method"]])),
				),
			],
			full_batch,
		);
		const report = fixture.task_text("report.md");

		expect({
			a_maximum_and_tie: report.includes(
				`| \`${fixture._root}/src/a.ts\` | 3 | \`callable-min-size\`, \`class-min-size\`, \`naming\` | — | — | In current batch |`,
			),
			b_maximum: report.includes(
				`| \`${fixture._root}/src/b.ts\` | 3 | \`callable-max-size\` | — | — | In current batch |`,
			),
		}).toEqual({ a_maximum_and_tie: true, b_maximum: true });
	});

	test("keeps per-file rows sorted regardless of diagnostic order", () => {
		reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
		});
		const violations = [
			class_minimum.parameterized_violation(
				"src/a.ts",
				1,
				new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "1"]])),
			),
			callable_maximum.parameterized_violation(
				"src/b.ts",
				1,
				new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Callable, "method"]])),
			),
		];
		reporting.format(violations, full_batch);
		const forward_report = fixture.task_text("report.md");
		violations.reverse();
		reporting.format(violations, full_batch);
		const reverse_report = fixture.task_text("report.md");

		expect(reverse_report).toBe(forward_report);
	});

	test("reports files outside the batch cap as deferred", () => {
		reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
		});
		reporting.format(
			[
				class_minimum.parameterized_violation(
					"src/a.ts",
					1,
					new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "1"]])),
				),
				callable_maximum.parameterized_violation(
					"src/b.ts",
					1,
					new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Callable, "method"]])),
				),
			],
			{ batch_size: 1, policy: "all", skip_review: false },
		);
		const report = fixture.task_text("report.md");

		expect(report.includes(`| \`${fixture._root}/src/b.ts\` | 3 | — | — | — | Deferred by batch cap |`)).toBe(true);
	});

	test("suppresses descendant diagnostics under a directory finding", () => {
		reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
		});
		reporting.format(
			[
				directory_rule.parameterized_violation(
					"src/dir",
					1,
					new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "1"]])),
				),
				class_minimum.parameterized_violation(
					"src/dir/child.ts",
					1,
					new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "1"]])),
				),
			],
			full_batch,
		);
		const report = fixture.task_text("report.md");

		expect({
			child_class_finding_visible: report.includes(
				`| \`${fixture._root}/src/dir/child.ts\` | 3 | \`class-min-size\` | — | — | In current batch |`,
			),
			directory_suppression_reported: report.includes(
				`class-min-size (line 1), directory suppression at \`${fixture._root}/src/dir\``,
			),
		}).toEqual({ child_class_finding_visible: false, directory_suppression_reported: true });
	});

	test("suppresses code diagnostics on a placed file under the all policy", () => {
		reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
		});
		reporting.format(
			[
				placement_rule.parameterized_violation(
					"src/placed.ts",
					1,
					new RuleParameters(
						new Map<RuleParameterName, string>([
							[RuleParameterName.Target, "src/placed.ts"],
							[RuleParameterName.Members, "Placed"],
							[RuleParameterName.Importers, "src/consumer.ts"],
							[RuleParameterName.PlacementMessage, "module is misplaced"],
							[RuleParameterName.Suggestions, "src/placed/placed.ts"],
							[RuleParameterName.Guidance, "Move the module with its owner."],
						]),
					),
				),
				naming.parameterized_violation(
					"src/placed.ts",
					2,
					new RuleParameters(
						new Map<RuleParameterName, string>([
							[RuleParameterName.Kind, "class"],
							[RuleParameterName.Name, "bad_name"],
							[RuleParameterName.WordCount, "7"],
						]),
					),
				),
			],
			full_batch,
		);
		const report = fixture.task_text("report.md");

		expect({
			placement_rule_visible: report.includes(
				`| \`${fixture._root}/src/placed.ts\` | 7 | \`module-placement\` | — | naming (line 2), placement suppression at \`${fixture._root}/src/placed.ts\` | In current batch |`,
			),
			code_rule_not_visible: report.includes(
				`| \`${fixture._root}/src/placed.ts\` | 7 | \`module-placement\`, \`naming\` | — | — | In current batch |`,
			),
		}).toEqual({ placement_rule_visible: true, code_rule_not_visible: false });
	});
});
