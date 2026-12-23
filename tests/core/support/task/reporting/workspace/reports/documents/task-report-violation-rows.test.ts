import { describe, expect, test } from "@jest/globals";
import { REPORT_RULE_DISPLAY_LIMIT } from "src/core/support/task/constants";
import { TaskReportModuleApiRows } from "src/core/support/task/reporting/workspace/reports/documents/task_report_module_api_rows";
import { TaskReportViolationRows } from "src/core/support/task/reporting/workspace/reports/documents/task_report_violation_rows";
import { ViolationValue } from "src/model/violation_value";
import type { ViolationContract } from "src/reporting_protocols";

describe("task report violation rows", () => {
	test("orders visible rules by frequency", () => {
		const violations = [
			new ViolationValue({ file: "a.ts", line: 1, rule_id: "rule_b", message: "b", hint: "b", scope_category: "file" }),
			new ViolationValue({ file: "a.ts", line: 2, rule_id: "rule_a", message: "a", hint: "a", scope_category: "file" }),
			new ViolationValue({ file: "b.ts", line: 1, rule_id: "rule_b", message: "b", hint: "b", scope_category: "file" }),
		];
		const rows = new TaskReportViolationRows(violations);

		expect(rows.visible_rows()).toEqual(["| file | `rule_b` | 2 | 2 |", "| file | `rule_a` | 1 | 1 |"]);
	});

	test("counts overflow rules and their distinct files", () => {
		const violations: ViolationContract[] = Array.from({ length: REPORT_RULE_DISPLAY_LIMIT + 2 }, (_, index) => {
			const suffix = String.fromCharCode("a".charCodeAt(0) + index);
			return new ViolationValue({
				file: index < REPORT_RULE_DISPLAY_LIMIT + 1 ? "a.ts" : "b.ts",
				line: index + 1,
				rule_id: `sample_rule_${suffix}`,
				message: "problem",
				hint: "fix",
				scope_category: "file",
			});
		});
		const rows = new TaskReportViolationRows(violations);

		expect({
			visible_count: rows.visible_rows().length,
			remaining: rows.remaining_row(),
		}).toEqual({
			visible_count: REPORT_RULE_DISPLAY_LIMIT,
			remaining: "| Mixed | Others | 2 | 2 |",
		});
	});

	test("scope category does not change which capped rule rows are selected", () => {
		const violations: ViolationContract[] = Array.from({ length: REPORT_RULE_DISPLAY_LIMIT + 1 }, (_, index) => {
			const suffix = String(index).padStart(2, "0");
			return new ViolationValue({
				file: `${suffix}.ts`,
				line: 1,
				rule_id: `rule_${suffix}`,
				message: "problem",
				hint: "fix",
				scope_category: index === 0 ? "project" : "file",
			});
		});
		const report = new TaskReportViolationRows(violations);
		const rows = report.visible_rows();

		expect({
			includes_first_rule: rows.some((row) => row.includes("`rule_00`")),
			includes_overflow_rule: rows.some((row) =>
				row.includes(`rule_${String(REPORT_RULE_DISPLAY_LIMIT).padStart(2, "0")}`),
			),
		}).toEqual({ includes_first_rule: true, includes_overflow_rule: false });
	});

	test("groups module API findings by imported module and lists injection files", () => {
		const violations = [
			new ViolationValue({
				file: "src/file-reader.ts",
				line: 4,
				rule_id: "module-api-adapter-protocol",
				message: 'calls imported from module "node:fs" must go through one shared adapter',
				hint: "Create one adapter.",
				scope_category: "file",
			}),
			new ViolationValue({
				file: "src/file-reader.ts",
				line: 8,
				rule_id: "module-api-adapter-protocol",
				message: 'calls imported from module "node:fs" must go through one shared adapter',
				hint: "Create one adapter.",
				scope_category: "file",
			}),
			new ViolationValue({
				file: "src/config-reader.ts",
				line: 2,
				rule_id: "module-api-adapter-protocol",
				message: 'calls imported from module "node:path" must go through one shared adapter',
				hint: "Create one adapter.",
				scope_category: "file",
			}),
		];

		const report_rows = new TaskReportModuleApiRows(violations);
		const module_names = report_rows.module_names();
		const module_api_rows = report_rows.rows();
		expect(module_names).toEqual(["node:fs", "node:path"]);
		expect(module_api_rows).toEqual([
			"| `node:fs` | 1 | `src/file-reader.ts:4`, `src/file-reader.ts:8` |",
			"| `node:path` | 1 | `src/config-reader.ts:2` |",
		]);
	});
});
