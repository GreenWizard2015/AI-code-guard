import { describe, expect, test } from "@jest/globals";
import { AgentPackagePlanner } from "src/core/support/task/reporting/workspace/task_selection/planning/agent_package_planner";
import { NodePathAdapter } from "src/node_path_adapter";
import { AgentPackagePlannerFindingFactory } from "tests/core/support/task/reporting/workspace/task_selection/agent_package_planner_finding_factory";

describe("agent package planner scope fallback", () => {
	test("fills remaining package slots from tests after the production pool is exhausted", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const production_findings = finding_factory.indexed("src/only-production.ts", 1, 1, "file");
		const test_findings = [
			...finding_factory.indexed("tests/fallback-a.test.ts", 1, 1, "file"),
			...finding_factory.indexed("tests/fallback-b.test.ts", 1, 1, "file"),
		];
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan([...test_findings, ...production_findings], [], 5, 10);
		const selected_files = plan.packages.flatMap((agent_package) => agent_package.files);
		const [production_file, first_fallback_test, second_fallback_test] = selected_files;

		expect({
			package_count: plan.packages.length,
			selected_file_count: selected_files.length,
			production_file,
			first_fallback_test,
			second_fallback_test,
			excluded_finding_count: plan.excluded_findings.length,
			test_file_count: plan.packages.flatMap((agent_package) => agent_package.test_paths).length,
		}).toEqual({
			package_count: 3,
			selected_file_count: 3,
			production_file: "src/only-production.ts",
			first_fallback_test: "tests/fallback-a.test.ts",
			second_fallback_test: "tests/fallback-b.test.ts",
			excluded_finding_count: 0,
			test_file_count: 2,
		});
	});

	test("returns no empty packages when both scope pools are empty", () => {
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan([], [], 5, 10);

		expect({
			package_count: plan.packages.length,
			excluded_finding_count: plan.excluded_findings.length,
		}).toEqual({ package_count: 0, excluded_finding_count: 0 });
	});
});
