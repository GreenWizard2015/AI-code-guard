import "src/core/project-context/lint_project_context_creator";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import "src/lint_stage_timer";
import { describe, expect, test } from "@jest/globals";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { TaskReporting } from "src/core/support/task/reporting/workspace/reports/documents/task_reporting";
import { TaskReportingMemoryFixture } from "tests/bridge/ts/core/support/task-reporting-memory-fixture";
import { TaskReportingScenario } from "tests/core/support/task/reporting/workspace/task_reporting_scenario";

describe("coding-lint task reporting totals", () => {
	test("reports all diagnostics while selecting task files by category", () => {
		const scenario = new TaskReportingScenario(new TaskReportingMemoryFixture());
		const fixture = scenario.create_fixture(scenario.reporting_files());
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const output = reporting.format(scenario.reporting_violations(), {
			batch_size: 1,
			skip_review: false,
		});
		expect({
			all_issues: output.includes("Total issues: 6."),
			all_files: output.includes("Total files: 2."),
		}).toEqual({ all_issues: true, all_files: true });
	});

	test("includes every category for the selected file", () => {
		const scenario = new TaskReportingScenario(new TaskReportingMemoryFixture());
		const fixture = scenario.create_fixture(scenario.reporting_files());
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const output = reporting.format(scenario.reporting_violations(), {
			batch_size: 1,
			skip_review: false,
		});
		const result = scenario.documents(fixture, output);
		expect({
			output_present: result.output.length > 0,
			file: result.report_details.includes("## "),
			parse_report: result.report.includes("| `parse-error[typescript]` | 2 | 1 |"),
			parse_problem: result.report_details.includes("Problem: parse-error message"),
			class_problem: result.report_details.includes("Problem: class-size message"),
			unused_problem: result.report_details.includes("Problem: unused-file message"),
			line: result.report_details.includes("- Line 1: const first = 1;"),
			class_report: result.report.includes("| `class-size[typescript]` | 1 | 1 |"),
			unused_report: result.report.includes("| `unused-file[typescript]` | 1 | 1 |"),
		}).toEqual({
			output_present: true,
			file: true,
			parse_report: true,
			parse_problem: true,
			class_problem: true,
			unused_problem: true,
			line: true,
			class_report: true,
			unused_report: true,
		});
	});

	test("skips the architecture review gate when requested", () => {
		const scenario = new TaskReportingScenario(new TaskReportingMemoryFixture());
		const fixture = scenario.create_fixture(new Map<string, string>());
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const output = reporting.format([], { batch_size: 10, skip_review: true });
		expect({
			counts: output.includes("Total issues: 0.\nTotal files: 0."),
			instruction: !output.includes("architecture-review-prompt.md"),
			report: output.includes("Report in file"),
		}).toEqual({ counts: true, instruction: true, report: true });
	});
});
