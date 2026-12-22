import { spawnSync } from "node:child_process";
import { describe, expect, test } from "@jest/globals";
import { NodePathAdapter } from "src/node_path_adapter";
import { AgentPackagePlanner } from "src/core/support/task/reporting/workspace/task_selection/planning/agent_package_planner";

describe("agent package planner with a large linked scope", () => {
	test("[local-process] finishes within the deadline and splits a large link across independent packages", () => {
		const child_source = [
			'import { AgentPackagePlanner } from "src/core/support/task/reporting/workspace/task_selection/planning/agent_package_planner";',
			'import { NodePathAdapter } from "src/node_path_adapter";',
			'import { ViolationValue } from "src/model/violation_value";',
			'const finding = (file, line, scope_category) => new ViolationValue({ file, line, message: `${file}:${line}`, hint: "fix", rule_id: "test-targets", scope_category });',
			"const linked_files = Array.from({ length: 146 }, (_unused, index) => `src/linked-${index}.ts`);",
			'const violations = [finding("tests/linked.test.ts", 1, 8), ...Array.from({ length: 30 }, (_unused, index) => finding(`src/independent-${index}.ts`, 1, index % 9))];',
			'const links = [{ test_file: "tests/linked.test.ts", production_files: linked_files }];',
			"const plan = new AgentPackagePlanner(process.cwd(), new NodePathAdapter()).plan(violations, links, 4, 10000);",
			'const linked_package = plan.packages.find((agent_package) => agent_package.files.includes("tests/linked.test.ts"));',
			"const result = { package_count: plan.packages.length, file_counts: plan.packages.map((agent_package) => agent_package.files.length).sort((left, right) => left - right), finding_count: plan.packages.reduce((total, agent_package) => total + agent_package.violations.length, 0), excluded_count: plan.excluded_findings.length, linked_scope_together: linked_package !== undefined && linked_files.every((file) => linked_package.files.includes(file)) };",
			"console.log(JSON.stringify(result));",
		].join("\n");
		const child_result = spawnSync(
			process.execPath,
			["--import", "tsx", "--input-type=module", "--eval", child_source],
			{ cwd: process.cwd(), encoding: "utf8", timeout: 10000 },
		);
		let child_error = "";
		if (child_result.error !== undefined) {
			child_error = child_result.error.message;
		}
		const report = JSON.parse(child_result.stdout);
		const direct_planner = new AgentPackagePlanner(process.cwd(), new NodePathAdapter());
		const direct_plan = direct_planner.plan([], [], 1, 10);
		expect({
			child_error,
			child_status: child_result.status,
			direct_package_count: direct_plan.packages.length,
			package_count: report.package_count,
			first_file_count: report.file_counts[0],
			second_file_count: report.file_counts[1],
			third_file_count: report.file_counts[2],
			fourth_file_count: report.file_counts[3],
			finding_count: report.finding_count,
			excluded_count: report.excluded_count,
			linked_scope_together: report.linked_scope_together,
		}).toEqual({
			child_error: "",
			child_status: 0,
			direct_package_count: 0,
			package_count: 4,
			first_file_count: 7,
			second_file_count: 8,
			third_file_count: 8,
			fourth_file_count: 8,
			finding_count: 31,
			excluded_count: 0,
			linked_scope_together: false,
		});
	});

	test("[local-process] reports invalid package limits from the child process", () => {
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		let planner_error = "";
		try {
			planner.plan([], [], 0, 10);
		} catch (error) {
			planner_error = String(error);
		}
		const child_source = [
			'import { AgentPackagePlanner } from "src/core/support/task/reporting/workspace/task_selection/planning/agent_package_planner";',
			'import { NodePathAdapter } from "src/node_path_adapter";',
			'new AgentPackagePlanner("/project", new NodePathAdapter()).plan([], [], 0, 10);',
		].join("\n");
		const result = spawnSync(process.execPath, ["--import", "tsx", "--input-type=module", "--eval", child_source], {
			cwd: process.cwd(),
			encoding: "utf8",
			timeout: 10000,
		});

		expect({ planner_error, status: result.status, error: result.stderr }).toEqual({
			planner_error: expect.stringContaining("Invalid --agents value: 0"),
			status: 1,
			error: expect.stringContaining("Invalid --agents value: 0"),
		});
	});
});
