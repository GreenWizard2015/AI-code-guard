import { describe, expect, test } from "@jest/globals";
import { AgentPackagePlanner } from "src/core/support/task/reporting/workspace/task_selection/planning/agent_package_planner";
import { NodePathAdapter } from "src/node_path_adapter";
import { AgentPackagePlannerFindingFactory } from "tests/core/support/task/reporting/workspace/task_selection/agent_package_planner_finding_factory";

describe("agent package planner capacity backfill", () => {
	test("counts a multi-finding file once and retains all its findings", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const violations = [
			...finding_factory.repeated("src/a.ts", 16, "folder"),
			...finding_factory.repeated("src/b.ts", 10, "folder"),
			...finding_factory.repeated("src/c.ts", 10, "folder"),
			...finding_factory.repeated("src/d.ts", 10, "folder"),
		];
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan(violations, [], 4, 10);
		expect({
			package_count: plan.packages.length,
			owned_file_count: plan.packages.reduce((total, agent_package) => total + agent_package.files.length, 0),
			packaged_count: plan.packages.reduce((total, agent_package) => total + agent_package.violations.length, 0),
			excluded_count: plan.excluded_findings.length,
		}).toEqual({
			package_count: 4,
			owned_file_count: 4,
			packaged_count: 46,
			excluded_count: 0,
		});
	});

	test("fills four ten-file packages", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const broad_scope_findings = Array.from({ length: 40 }, (_unused, index) => {
			const file = `src/high-${String(index).padStart(2, "0")}.ts`;
			return finding_factory.repeated(file, 2, "project");
		}).flat();
		const narrow_scope_findings = [
			...finding_factory.repeated("src/low-a.ts", 3, "file"),
			...finding_factory.repeated("src/low-b.ts", 3, "file"),
		];
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan([...broad_scope_findings, ...narrow_scope_findings], [], 4, 10);
		const package_file_counts = plan.packages.map((agent_package) => agent_package.files.length);

		expect({
			package_count: plan.packages.length,
			first_package_file_count: package_file_counts[0],
			second_package_file_count: package_file_counts[1],
			third_package_file_count: package_file_counts[2],
			fourth_package_file_count: package_file_counts[3],
		}).toEqual({
			package_count: 4,
			first_package_file_count: 10,
			second_package_file_count: 10,
			third_package_file_count: 10,
			fourth_package_file_count: 10,
		});
	});

	test("retains files in stable order and excludes excess files whole", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const broad_scope_findings = Array.from({ length: 40 }, (_unused, index) => {
			const file = `src/high-${String(index).padStart(2, "0")}.ts`;
			return finding_factory.repeated(file, 2, "project");
		}).flat();
		const narrow_scope_findings = [
			...finding_factory.repeated("src/low-a.ts", 3, "file"),
			...finding_factory.repeated("src/low-b.ts", 3, "file"),
		];
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan([...broad_scope_findings, ...narrow_scope_findings], [], 4, 10);
		const packaged_files = plan.packages.flatMap((agent_package) => agent_package.files);
		const retained_broad_scope_files = packaged_files.filter((file) => file.startsWith("src/high-"));
		const excluded_file_set = new Set(plan.excluded_findings.map((finding) => finding.file()));
		const excluded_files = [...excluded_file_set];
		excluded_files.sort();

		expect({
			retained_broad_scope_file_count: retained_broad_scope_files.length,
			excluded_finding_count: plan.excluded_findings.length,
			excluded_files,
		}).toEqual({
			retained_broad_scope_file_count: 40,
			excluded_finding_count: 6,
			excluded_files: ["src/low-a.ts", "src/low-b.ts"],
		});
	});

	test("keeps ordinary package assignment behavior", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const ordinary_plan = planner.plan(finding_factory.repeated("src/smoke.ts", 1, "project"), [], 1, 10);
		const ordinary_package = ordinary_plan.packages[0];
		let ordinary_finding_count = 0;
		if (ordinary_package !== undefined) {
			ordinary_finding_count = ordinary_package.violations.length;
		}

		expect({ package_count: ordinary_plan.packages.length, finding_count: ordinary_finding_count }).toEqual({
			package_count: 1,
			finding_count: 1,
		});
	});
});
