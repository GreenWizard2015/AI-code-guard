import "src/core/project-context/lint_project_context_creator";
import "src/lint_stage_timer";
import { describe, expect, test } from "@jest/globals";
import { ReportStatus } from "src/core/support/reporting/report_status";
import { ViolationValue } from "src/model/violation_value";

describe("report status", () => {
	test("summarizes diagnostics and counts distinct files", () => {
		const status = new ReportStatus([
			new ViolationValue({
				file: "a.ts",
				line: 1,
				message: "first",
				hint: "fix",
				rule_id: "parse-error",
				scope_category: "file",
			}),
			new ViolationValue({
				file: "a.ts",
				line: 2,
				message: "second",
				hint: "fix",
				rule_id: "parse-error",
				scope_category: "file",
			}),
			new ViolationValue({
				file: "b.ts",
				line: 1,
				message: "third",
				hint: "fix",
				rule_id: "parse-error",
				scope_category: "project",
			}),
		]);
		expect({ summary: status.summary(), counts: status.counts(), failed: status.failed() }).toEqual({
			summary: "Total issues: 3.\nTotal files: 2.",
			counts: { total: 3, files: 2 },
			failed: true,
		});
	});

	test("empty status has zero counts and no failure state", () => {
		const status = new ReportStatus([]);
		expect({ summary: status.summary(), counts: status.counts(), failed: status.failed() }).toEqual({
			summary: "Total issues: 0.\nTotal files: 0.",
			counts: { total: 0, files: 0 },
			failed: false,
		});
	});
});
