import { describe, expect, test } from "@jest/globals";
import { RULE_DATA_BY_ID } from "constants/constants";
import type { CliLintReportRequest } from "src/core/cli_types";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { CliResultReporter } from "src/core/support/reporting/cli_result_reporter";
import { PerformanceReport } from "src/core/support/reporting/performance_report";
import { TaskReporting } from "src/core/support/task/reporting/workspace/reports/documents/task_reporting";
import { LintStageTimer } from "src/lint_stage_timer";
import { ViolationValue } from "src/model/violation_value";
import { NodePathAdapter } from "src/node_path_adapter";
import { TaskReportingMemoryFixture } from "tests/bridge/ts/core/support/task-reporting-memory-fixture";

describe("coding-lint task reporting summaries", () => {
	test("reports all diagnostics as problems", () => {
		const fixture_builder = new TaskReportingMemoryFixture();
		const fixture = fixture_builder.create(new Map([["a.ts", "const first = 1;\n"]]));
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		reporting.format(
			[
				new ViolationValue({
					file: "a.ts",
					line: 1,
					message: "responsibilities-wording message",
					hint: "responsibilities-wording hint",
					rule_id: "responsibilities-wording",
					scope_category: "file",
				}),
			],
			{
				batch_size: 10,
				skip_review: false,
			},
		);
		expect(fixture.task_text("report.md")).toContain("| `responsibilities-wording[typescript]` | 1 | 1 |");
	});

	test("reports the ten most frequent rules and aggregates the rest", () => {
		const fixture_builder = new TaskReportingMemoryFixture();
		const fixture = fixture_builder.create(new Map([["a.ts", "const first = 1;\n"]]));
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const all_rule_ids = [...RULE_DATA_BY_ID.keys()];
		const rule_ids = all_rule_ids.slice(0, 12);
		const violations = rule_ids.map(
			(rule_id, index) =>
				new ViolationValue({
					file: `file-${index}.ts`,
					line: index + 1,
					message: `${rule_id} message`,
					hint: `${rule_id} hint`,
					rule_id,
					scope_category: "file",
				}),
		);
		reporting.format(violations, {
			batch_size: 20,
			skip_review: true,
		});
		const report = fixture.task_text("report.md");
		const summary = report.slice(0, report.indexOf("## File fix plan"));
		const visible_rule_rows = summary.match(/^\| [^|]+ \| `/gmu);
		let visible_rule_count = 0;
		if (visible_rule_rows !== null) {
			visible_rule_count = visible_rule_rows.length;
		}
		expect({
			visible_rule_count,
			aggregated_row: report.includes("| Mixed | Others | 2 | 2 |"),
		}).toEqual({ visible_rule_count: 10, aggregated_row: true });
	});

	test("stores the run summary in report.md", () => {
		const fixture_builder = new TaskReportingMemoryFixture();
		const fixture = fixture_builder.create(new Map([["a.ts", "const first = 1;\n"]]));
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		reporting.format([], {
			batch_size: 10,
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
		const fixture_builder = new TaskReportingMemoryFixture();
		const fixture = fixture_builder.create(new Map([["a.ts", "const first = 1;\n"]]));
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const reporter = new CliResultReporter(reporting, fixture._root, fixture._file_io, new NodePathAdapter());
		const report = { files: [], violations: [] };
		const options = {
			project: { root: fixture._root, ignored_directories: [], entry_files: [] },
			review: { skip_review: false, force_review: false, review_agent: "none" as const, review_stages: [] },
			task: {
				batch_size: 10 as const,
				agent_mode: { package_count: 0, test_target_links: [], recommend_agents: false },
				cache_miss_usage: 101,
			},
			source_filter: { check_source_filters: false },
		};
		const request: CliLintReportRequest = {
			report,
			options,
			test_target_links: [],
			agent_package_mode: { package_count: 0, recommend_agents: false },
		};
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

	test("reports source-filter difference directions", () => {
		const fixture_builder = new TaskReportingMemoryFixture();
		const fixture = fixture_builder.create(new Map([["a.ts", "const first = 1;\n"]]));
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const reporter = new CliResultReporter(reporting, fixture._root, fixture._file_io, new NodePathAdapter());
		const violation = new ViolationValue({
			file: "src/example.ts",
			line: 4,
			message: "source filter mismatch",
			hint: "",
			rule_id: "source-filter-rule",
			scope_category: "file",
		});
		const output = reporter.filter_difference_output({
			kind: "completed",
			differences: [
				{ kind: "filtered-only", violation },
				{ kind: "unfiltered-only", violation },
			],
			files_checked: 2,
		});
		expect(output).toEqual({
			error: true,
			summary: "Source filter check: 2 diagnostic differences across 2 files.",
			details: [
				"  src/example.ts:4 source-filter-rule (only with filters): source filter mismatch",
				"  src/example.ts:4 source-filter-rule (only without filters): source filter mismatch",
			],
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
			cache_statistics: [],
		});
		const performance = report.performance_document();
		expect({
			parse: performance.includes("| analysis.parse | 0.400 sec |"),
			types: performance.includes("| analysis.parse.types | 0.100 sec |"),
			total: performance.includes("| Total measured stages | 1.000 sec |"),
		}).toEqual({ parse: true, types: true, total: true });
	});

	test("reports cache hits, misses, and files with analysis-cache misses", () => {
		const timer = new LintStageTimer();
		timer.cache_lookup({ cache_name: "File analysis", hit: true, file: "a.ts" });
		timer.cache_lookup({ cache_name: "File analysis", hit: false, file: "b.ts" });
		timer.cache_lookup({ cache_name: "Complete lint result", hit: false, file: "" });
		const report = new PerformanceReport({
			root: "/project",
			files: ["a.ts", "b.ts"],
			durations: [],
			cache_statistics: timer.cache_statistics(),
		});
		const performance = report.performance_document();
		expect({
			file_cache_stats: performance.includes("| File analysis | 2 | 1 | 1 |"),
			complete_cache_stats: performance.includes("| Complete lint result | 1 | 0 | 1 |"),
			miss_file: performance.includes("- `b.ts`"),
			no_hit_file_marked_as_miss: !performance.includes("- `a.ts`"),
		}).toEqual({
			file_cache_stats: true,
			complete_cache_stats: true,
			miss_file: true,
			no_hit_file_marked_as_miss: true,
		});
	});
});
