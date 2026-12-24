import "src/core/project-context/lint_project_context_creator";
import "src/lint_stage_timer";
import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { TaskReporting } from "src/core/support/task/reporting/workspace/reports/documents/task_reporting";
import { TaskReportingMemoryFixture } from "tests/bridge/ts/core/support/task-reporting-memory-fixture";
import { TaskReportingScenario } from "tests/core/support/task/reporting/workspace/task_reporting_scenario";

describe("coding-lint task reporting selection", () => {
	test("includes every finding from selected files in the first category", () => {
		const scenario = new TaskReportingScenario(new TaskReportingMemoryFixture());
		const files = new Map([
			["a.ts", "const a = 1;\n"],
			["b.ts", "const b = 1;\n"],
			["c.ts", "const c = 1;\n"],
		]);
		const violations = [
			scenario.violation("a.ts", 1, "parse-error"),
			scenario.violation("a.ts", 1, "class-size"),
			scenario.violation("a.ts", 1, "unused-file"),
			scenario.violation("b.ts", 1, "class-size"),
			scenario.violation("c.ts", 1, "naming"),
		];
		const fixture = scenario.create_fixture(files);
		const crypto_adapter = new NodeCryptoAdapter();
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter,
			unique_token_adapter: crypto_adapter,
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const output = reporting.format(violations, {
			batch_size: 9999,
			skip_review: true,
		});
		const issue_document = fixture.task_text("report.md");
		const all_files_selected =
			issue_document.includes("/a.ts") && issue_document.includes("/b.ts") && issue_document.includes("/c.ts");
		const folder_scope_problem_in_selected_file = issue_document.includes("unused-file message");
		const other_file_finding = issue_document.includes("naming message");
		expect({
			project_totals: output.includes("Total issues: 5.") && output.includes("Total files: 3."),
			all_files_selected,
			folder_scope_problem_in_selected_file,
			other_file_finding,
		}).toEqual({
			project_totals: true,
			all_files_selected: true,
			folder_scope_problem_in_selected_file: true,
			other_file_finding: true,
		});
	});

	test("selects all findings in the first visible category without changing project totals", () => {
		const scenario = new TaskReportingScenario(new TaskReportingMemoryFixture());
		const files = new Map([
			["a.ts", "const a = 1;\n"],
			["b.ts", "const b = 1;\n"],
			["c.ts", "const c = 1;\n"],
		]);
		const violations = [
			scenario.violation("a.ts", 1, "parse-error"),
			scenario.violation("a.ts", 1, "parse-error"),
			scenario.violation("a.ts", 1, "unused-file"),
			scenario.violation("b.ts", 1, "class-size"),
			scenario.violation("c.ts", 1, "naming"),
		];
		const fixture = scenario.create_fixture(files);
		const crypto_adapter = new NodeCryptoAdapter();
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter,
			unique_token_adapter: crypto_adapter,
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const first_output = reporting.format(violations, {
			batch_size: 9999,
			skip_review: true,
		});
		const selected_report = fixture.task_text("report.md");
		const selected_report_sections = selected_report.split("## File fix plan");
		const selected_details = selected_report_sections[0] ?? "";
		const selected_parse_error = selected_details.includes("| file | `parse-error[typescript]` |");
		const selected_class_size = selected_details.includes("| file | `class-size[typescript]` |");
		const selected_naming = selected_details.includes("| project | `naming[typescript]` |");

		expect({
			selected_totals: first_output.includes("Total issues: 5.") && first_output.includes("Total files: 3."),
			first_category_files: selected_parse_error && selected_class_size && selected_naming,
		}).toEqual({
			selected_totals: true,
			first_category_files: true,
		});
	});

	test("repeated reports keep project totals stable", () => {
		const scenario = new TaskReportingScenario(new TaskReportingMemoryFixture());
		const files = new Map([
			["a.ts", "const a = 1;\n"],
			["b.ts", "const b = 1;\n"],
			["c.ts", "const c = 1;\n"],
		]);
		const violations = [
			scenario.violation("a.ts", 1, "parse-error"),
			scenario.violation("a.ts", 1, "parse-error"),
			scenario.violation("a.ts", 1, "unused-file"),
			scenario.violation("b.ts", 1, "class-size"),
			scenario.violation("c.ts", 1, "naming"),
		];
		const fixture = scenario.create_fixture(files);
		const crypto_adapter = new NodeCryptoAdapter();
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter,
			unique_token_adapter: crypto_adapter,
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const first_output = reporting.format(violations, { batch_size: 9999, skip_review: true });
		const repeated_output = reporting.format(violations, { batch_size: 9999, skip_review: true });
		const first_output_has_totals =
			first_output.includes("Total issues: 5.") && first_output.includes("Total files: 3.");
		const repeated_output_has_totals =
			repeated_output.includes("Total issues: 5.") && repeated_output.includes("Total files: 3.");

		expect({
			totals_stable: first_output_has_totals && repeated_output_has_totals,
		}).toEqual({
			totals_stable: true,
		});
	});

	test("repeated reports retain categories and file-scope findings", () => {
		const scenario = new TaskReportingScenario(new TaskReportingMemoryFixture());
		const files = new Map([
			["a.ts", "const a = 1;\n"],
			["b.ts", "const b = 1;\n"],
		]);
		const violations = [
			scenario.violation("a.ts", 1, "parse-error"),
			scenario.violation("a.ts", 1, "parse-error"),
			scenario.violation("a.ts", 1, "unused-file"),
			scenario.violation("b.ts", 1, "class-size"),
			scenario.violation("b.ts", 1, "naming"),
		];
		const fixture = scenario.create_fixture(files);
		const crypto_adapter = new NodeCryptoAdapter();
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter,
			unique_token_adapter: crypto_adapter,
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		reporting.format(violations, { batch_size: 9999, skip_review: true });
		const first_report = fixture.task_text("report.md");
		reporting.format(violations, { batch_size: 9999, skip_review: true });
		const repeated_report = fixture.task_text("report.md");
		const repeated_report_sections = repeated_report.split("## File fix plan");
		const details = repeated_report_sections[0] ?? "";
		expect({
			parse_error_category: details.includes("| file | `parse-error[typescript]` |"),
			class_size_category: details.includes("| file | `class-size[typescript]` |"),
			naming_category: details.includes("| project | `naming[typescript]` |"),
			unused_finding_retained: repeated_report.includes("unused-file message"),
			naming_finding_retained: repeated_report.includes("naming message"),
			file_scope_finding_not_deferred: !first_report.includes("`a.ts:1` (file, unused-file): unused-file message"),
		}).toEqual({
			parse_error_category: true,
			class_size_category: true,
			naming_category: true,
			unused_finding_retained: true,
			naming_finding_retained: true,
			file_scope_finding_not_deferred: true,
		});
	});

	test("selects every finding in the first visible category", () => {
		const scenario = new TaskReportingScenario(new TaskReportingMemoryFixture());
		const files = new Map([
			["a.ts", "const a = 1;\n"],
			["b.ts", "const b = 1;\n"],
		]);
		const violations = [
			scenario.violation("a.ts", 1, "class-size"),
			scenario.violation("b.ts", 1, "parse-error"),
			scenario.violation("b.ts", 1, "parse-error"),
			scenario.violation("b.ts", 1, "unused-file"),
		];
		const fixture = scenario.create_fixture(files);
		const crypto_adapter = new NodeCryptoAdapter();
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter,
			unique_token_adapter: crypto_adapter,
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		reporting.format(violations, {
			batch_size: 1,
			skip_review: true,
		});
		const report = fixture.task_text("report.md");
		const issue_document = report.slice(report.lastIndexOf("# parse-error"));
		expect({
			dominant_group_file_selected: issue_document.includes("/b.ts"),
			other_file_in_category_excluded: !issue_document.includes("/a.ts"),
			all_problems_in_selected_file: issue_document.includes("parse-error message"),
		}).toEqual({
			dominant_group_file_selected: true,
			other_file_in_category_excluded: true,
			all_problems_in_selected_file: true,
		});
	});
});
