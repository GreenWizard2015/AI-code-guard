import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { TaskReporting } from "src/core/support/task/reporting/workspace/reports/documents/task_reporting";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import { RuleParameters } from "src/rule_parameters";
import { RuleParameterName } from "src/types";
import { TaskReportingMemoryFixture } from "tests/bridge/ts/core/support/task-reporting-memory-fixture";

describe("transformation reporting selection", () => {
	test("selects only the first visible category", () => {
		const placement = new DiagnosticRule("module-placement");
		const imports = new DiagnosticRule("missing-import");
		const fixture_factory = new TaskReportingMemoryFixture();
		const fixture = fixture_factory.create(
			new Map([
				["a-import.ts", 'import { Order } from "./missing";'],
				["z-move.ts", "export class Order {}"],
			]),
		);
		const root = fixture._root;
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const move = placement.parameterized_violation(
			"z-move.ts",
			1,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Target, "z-move.ts"],
					[RuleParameterName.Importers, "a-import.ts"],
					[RuleParameterName.Members, "Order"],
					[RuleParameterName.PlacementMessage, "module is misplaced"],
					[RuleParameterName.Suggestions, "orders/order.ts"],
					[RuleParameterName.Guidance, "Keep the module with its owner."],
				]),
			),
		);
		reporting.format(
			[
				imports.parameterized_violation(
					"a-import.ts",
					1,
					new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Specifier, "./missing"]])),
				),
				move,
			],
			{
				batch_size: 1,
				skip_review: false,
			},
		);
		const document = fixture._file_io.file(join(root, ".ai-code-guard/report.md")).file_text();
		expect({
			moved_file: document.includes(`## ${join(root, "z-move.ts")}`),
			import_file: document.includes(`## ${join(root, "a-import.ts")}`),
			destination: document.includes("orders/order.ts"),
		}).toEqual({ moved_file: false, import_file: true, destination: true });
	});

	test("reports directory findings and hides nested-file findings", () => {
		const fixture_factory = new TaskReportingMemoryFixture();
		const fixture = fixture_factory.create(
			new Map([
				["src/parser/child.ts", "export class Child {}"],
				["src/other.ts", "export class Other {}"],
			]),
		);
		const root = fixture._root;
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const directory_rule = new DiagnosticRule("directory-class-min-size");
		const directory_file_rule = new DiagnosticRule("directory-min-size");
		const import_rule = new DiagnosticRule("missing-import");
		const directory_finding = directory_rule.parameterized_violation(
			"src/parser",
			1,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "1"]])),
		);
		const directory_file_finding = directory_file_rule.parameterized_violation(
			"src/parser",
			1,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "1"]])),
		);
		const child_finding = import_rule.parameterized_violation(
			"src/parser/child.ts",
			1,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Specifier, "./missing"]])),
		);
		const unrelated_finding = import_rule.parameterized_violation(
			"src/other.ts",
			1,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Specifier, "./missing"]])),
		);

		reporting.format([directory_finding, directory_file_finding, child_finding, unrelated_finding], {
			batch_size: 10,
			skip_review: false,
		});
		const document = fixture._file_io.file(join(root, ".ai-code-guard/report.md")).file_text();

		expect({
			selected_class_finding: document.includes("directory contains too few classes"),
			selected_file_finding: document.includes("directory contains too few files"),
			nested_file_finding: document.includes(`## ${join(root, "src/parser/child.ts")}`),
			unrelated_file_finding: document.includes(`## ${join(root, "src/other.ts")}`),
		}).toEqual({
			selected_class_finding: true,
			selected_file_finding: true,
			nested_file_finding: false,
			unrelated_file_finding: true,
		});
	});

	test("reports every diagnostic in each selected file", () => {
		const fixture_factory = new TaskReportingMemoryFixture();
		const fixture = fixture_factory.create(
			new Map([
				["a-high.ts", "export class High {}\n"],
				["z-high.ts", "export class OtherHigh {}\n"],
				["m-lower.ts", "export const lower = 1;\n"],
			]),
		);
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const class_minimum = new DiagnosticRule("class-min-size");
		const callable_minimum = new DiagnosticRule("callable-min-size");
		const callable_maximum = new DiagnosticRule("callable-max-size");
		const naming = new DiagnosticRule("naming");
		reporting.format(
			[
				class_minimum.parameterized_violation(
					"a-high.ts",
					1,
					new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "1"]])),
				),
				callable_minimum.parameterized_violation(
					"a-high.ts",
					1,
					new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Callable, "method"]])),
				),
				naming.parameterized_violation(
					"a-high.ts",
					1,
					new RuleParameters(
						new Map<RuleParameterName, string>([
							[RuleParameterName.Kind, "class"],
							[RuleParameterName.Name, "bad_name"],
							[RuleParameterName.WordCount, "7"],
						]),
					),
				),
				class_minimum.parameterized_violation(
					"z-high.ts",
					1,
					new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, "1"]])),
				),
				callable_maximum.parameterized_violation(
					"m-lower.ts",
					1,
					new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Callable, "method"]])),
				),
			],
			{ batch_size: 10, skip_review: false },
		);
		const document = fixture._file_io.file(join(fixture._root, ".ai-code-guard/report.md")).file_text();

		expect({
			high_tie_a: document.includes("# class-min-size") && document.includes("# callable-min-size"),
			high_tie_b: document.includes(`## ${join(fixture._root, "z-high.ts")}`),
			narrow_scope_file: document.includes(`## ${join(fixture._root, "m-lower.ts")}`),
			same_file_narrow_scope: document.includes("# naming"),
		}).toEqual({
			high_tie_a: true,
			high_tie_b: true,
			narrow_scope_file: true,
			same_file_narrow_scope: true,
		});
	});
});
