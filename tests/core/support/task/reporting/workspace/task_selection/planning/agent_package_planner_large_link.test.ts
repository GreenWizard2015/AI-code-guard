import { describe, expect, test } from "@jest/globals";
import { NodePathAdapter } from "src/node_path_adapter";
import { AgentPackagePlanner } from "src/core/support/task/reporting/workspace/task_selection/planning/agent_package_planner";

import { AgentPackagePlannerFindingFactory } from "tests/core/support/task/reporting/workspace/task_selection/agent_package_planner_finding_factory";
import { AgentPackagePlannerLargeLinkScenario } from "tests/core/support/task/reporting/workspace/task_selection/planning/agent_package_planner_large_link_scenario";

describe("agent package planner with a large linked scope", () => {
	test("keeps ordinary packages within their file capacity", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan(finding_factory.indexed("src/small-{index}.ts", 10, 1, "project"), [], 1, 10);
		const packages = plan.packages;
		const first_package = packages[0];
		let assigned_count = 0;
		if (first_package !== undefined) {
			assigned_count = first_package.violations.length;
		}
		let file_count = 0;
		if (first_package !== undefined) {
			file_count = first_package.files.length;
		}
		expect({ package_count: packages.length, assigned_count, file_count }).toEqual({
			package_count: 1,
			assigned_count: 10,
			file_count: 10,
		});
	});
	test("returns an empty assignment when there are no findings", () => {
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan([], [], 2, 10);

		expect({ requested_count: plan.requested_count, packages: plan.packages }).toEqual({
			requested_count: 2,
			packages: [],
		});
	});

	test("keeps the requested package count when test links form one large transitive component", () => {
		const scenario = new AgentPackagePlannerLargeLinkScenario(new AgentPackagePlannerFindingFactory());
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan(scenario.violations(), scenario.links(), 5, 20);

		expect(plan.packages.length).toBe(5);
	});

	test("assigns every file to one package within capacity and retains all findings", () => {
		const scenario = new AgentPackagePlannerLargeLinkScenario(new AgentPackagePlannerFindingFactory());
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan(scenario.violations(), scenario.links(), 5, 20);
		const file_owner_counts = new Map<string, number>();
		for (const agent_package of plan.packages) {
			for (const file of agent_package.files) {
				file_owner_counts.set(file, (file_owner_counts.get(file) ?? 0) + 1);
			}
		}
		const file_owner_counts_by_file = [...file_owner_counts.values()];
		const assigned_findings = plan.packages.flatMap((agent_package) => agent_package.violations);
		const package_file_counts_by_name = Object.fromEntries(
			plan.packages.map((agent_package, index) => [`package_${index + 1}`, agent_package.files.length]),
		);

		expect({
			package_file_counts: package_file_counts_by_name,
			assigned_finding_count: assigned_findings.length,
			excluded_finding_count: plan.excluded_findings.length,
			files_have_one_owner: file_owner_counts_by_file.every((count) => count === 1),
		}).toEqual({
			package_file_counts: {
				package_1: 20,
				package_2: 20,
				package_3: 20,
				package_4: 20,
				package_5: 20,
			},
			assigned_finding_count: 100,
			excluded_finding_count: 0,
			files_have_one_owner: true,
		});
	});
});
