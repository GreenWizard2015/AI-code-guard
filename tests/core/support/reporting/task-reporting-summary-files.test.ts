import { describe, expect, test } from "@jest/globals";
import { RULE_DOCUMENT_PATHS_BY_ID } from "src/constants";
import { CliResultReporter } from "src/core/support/reporting/cli_result_reporter";
import { PerformanceReport } from "src/core/support/reporting/performance_report";
import { TaskReporting } from "src/core/support/task/reporting/workspace/reports/documents/task_reporting";
import type { CliLintReportRequest } from "src/core/types";
import { LintStageTimer } from "src/lint_stage_timer";
import { ViolationValue } from "src/model/violation_value";
import { TaskReportingMemoryFixture } from "tests/bridge/ts/core/support/task-reporting-memory-fixture";

describe("coding-lint task reporting summaries", () => {
	const fixture_factory = new TaskReportingMemoryFixture();
	/** Responsibilities: _summary violation construction_. **/
	const violation = (file: string, line: number, rule_id: string, priority: number): ViolationValue =>
		new ViolationValue({
			file,
			line,
			message: `${rule_id} message`,
			hint: `${rule_id} hint`,
			rule_id,
			priority,
		});

	test("reports priority zero diagnostics as problems", () => {
		const fixture = fixture_factory.create(new Map([["a.ts", "const first = 1;\n"]]));
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
		});
		reporting.format([violation("a.ts", 1, "responsibilities-wording", 0)], {
			batch_size: 10,
			policy: "top-category",
			skip_review: false,
		});
		expect(fixture.task_text("report.md")).toContain("| `responsibilities-wording[typescript]` | 1 | 1 |");
	});

	test("reports the ten most frequent rules and aggregates the rest", () => {
		const fixture = fixture_factory.create(new Map([["a.ts", "const first = 1;\n"]]));
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
		});
		const all_rule_ids = [...RULE_DOCUMENT_PATHS_BY_ID.keys()];
		const rule_ids = all_rule_ids.slice(0, 12);
		const violations = rule_ids.map((rule_id, index) => violation(`file-${index}.ts`, index + 1, rule_id, 2));
		reporting.format(violations, {
			batch_size: 20,
			policy: "all",
			skip_review: true,
		});
		const report = fixture.task_text("report.md");
		const summary = report.slice(0, report.indexOf("## File fix plan"));
		const visible_rule_rows = summary.match(/^\| `/gmu);
		let visible_rule_count = 0;
		if (visible_rule_rows !== null) {
			visible_rule_count = visible_rule_rows.length;
		}
		expect({
			visible_rule_count,
			aggregated_row: report.includes("| Others | 2 | 2 |"),
		}).toEqual({ visible_rule_count: 10, aggregated_row: true });
	});

	test("stores the run summary in report.md", () => {
		const fixture = fixture_factory.create(new Map([["a.ts", "const first = 1;\n"]]));
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
		});
		reporting.format([], {
			batch_size: 10,
			policy: "all",
			skip_review: true,
		});
		const report = fixture.task_text("report.md");
		expect({
			run_summary: report.includes("## Run output"),
			zero_total: report.includes("Total issues: 0."),
			includes_report_self_link: report.includes("Report in file"),
		}).toEqual({ run_summary: true, zero_total: true, includes_report_self_link: false });
	});

	test("captures CLI diagnostics and performance output", () => {
		const fixture = fixture_factory.create(new Map([["a.ts", "const first = 1;\n"]]));
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
		});
		const reporter = new CliResultReporter(reporting, fixture._root, fixture._file_io);
		const report = { files: [], violations: [] };
		const options = {
			root: fixture._root,
			ignored_directories: [],
			entry_files: [],
			skip_review: false,
			force_review: false,
			review_agent: "none" as const,
			review_stages: [],
			batch_size: 10,
			policy: "all" as const,
			agent_mode: { package_count: 0, test_target_links: [], recommend_agents: false },
		};
		const request: CliLintReportRequest = { report, options, test_target_links: [] };
		reporter.report_lint(request);
		reporter.report_performance(report, options, new LintStageTimer());
		const result = {
			report: fixture.task_text("report.md"),
			performance: fixture.task_text("performance.md"),
		};
		expect({
			report_has_run_summary: result.report.includes("## Run output"),
			performance_header: result.performance.includes("# Linter performance"),
			performance_files: result.performance.includes("- Total files: 0"),
		}).toEqual({
			report_has_run_summary: true,
			performance_header: true,
			performance_files: true,
		});
	});

	test("writes nested performance stages without double-counting", () => {
		const report = new PerformanceReport({
			root: "/project",
			files: ["source.ts"],
			durations: [
				{ name: "analysis", duration_ms: 1000 },
				{ name: "analysis.parse", duration_ms: 400 },
				{ name: "analysis.parse.types", duration_ms: 100 },
			],
		});
		const performance = report.markdown();
		expect({
			parse: performance.includes("| analysis.parse | 0.400 sec |"),
			types: performance.includes("| analysis.parse.types | 0.100 sec |"),
			total: performance.includes("| Total measured stages | 1.000 sec |"),
		}).toEqual({ parse: true, types: true, total: true });
	});
});
