import { describe, expect, test } from "@jest/globals";
import { NodePathAdapter } from "src/node_path_adapter";
import { AgentPackagePlanner } from "src/core/support/task/reporting/workspace/task_selection/planning/agent_package_planner";
import { AgentPackagePlannerFindingFactory } from "tests/core/support/task/reporting/workspace/task_selection/agent_package_planner_finding_factory";
import { AgentPackagePlannerSnapshotFixture } from "tests/core/support/task/reporting/workspace/task_selection/planning/agent_package_planner_snapshot_fixture";

describe("agent package planner history", () => {
	test("fits the 52-finding snapshot into the maximum feasible packages", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const fixture = new AgentPackagePlannerSnapshotFixture(finding_factory);
		const plan = fixture.plan(new AgentPackagePlanner("/project", new NodePathAdapter()));
		const package_file_counts = plan.packages.map((agent_package) => agent_package.files.length);
		const package_file_total = package_file_counts.reduce((total, count) => total + count, 0);
		const all_package_file_counts_are_feasible = package_file_counts.every((count) => count >= 1 && count <= 50);

		expect({ package_count: plan.packages.length, package_file_total, all_package_file_counts_are_feasible }).toEqual({
			package_count: 4,
			package_file_total: 16,
			all_package_file_counts_are_feasible: true,
		});
	});

	test("retains every finding when linked scopes span independent packages", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const fixture = new AgentPackagePlannerSnapshotFixture(finding_factory);
		const plan = fixture.plan(new AgentPackagePlanner("/project", new NodePathAdapter()));
		const packaged_findings = plan.packages.flatMap((agent_package) => agent_package.violations);
		const unique_packaged_findings = new Set(packaged_findings);
		const emitted_links_are_package_local = plan.packages.every((agent_package) => {
			return agent_package.test_target_links.every((link) => {
				const test_file_is_packaged = agent_package.files.includes(link.test_file);
				const production_files_are_packaged = link.production_files.every((file) => agent_package.files.includes(file));
				return test_file_is_packaged && production_files_are_packaged;
			});
		});

		expect({
			emitted_links_are_package_local,
			packaged_finding_count: packaged_findings.length,
			unique_packaged_finding_count: unique_packaged_findings.size,
			excluded_finding_count: plan.excluded_findings.length,
		}).toEqual({
			emitted_links_are_package_local: true,
			packaged_finding_count: 52,
			unique_packaged_finding_count: 52,
			excluded_finding_count: 0,
		});
	});

	test("keeps folder ownership on an identical rerun", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const violations = [
			...finding_factory.indexed("src/a/file-{index}.ts", 10, 1, "folder"),
			...finding_factory.indexed("src/b/file-{index}.ts", 10, 1, "folder"),
		];
		const first_planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const first_plan = first_planner.plan(violations, [], 2, 10);
		const previous_assignments = first_plan.packages.map(({ number, files, path_scopes }) => ({
			package_number: number,
			files,
			path_scopes,
		}));
		const repeated_planner = new AgentPackagePlanner("/project", new NodePathAdapter(), previous_assignments);
		const repeated_plan = repeated_planner.plan(violations, [], 2, 10);

		expect(repeated_plan.packages.map(({ number, path_scopes }) => [number, path_scopes])).toEqual(
			first_plan.packages.map(({ number, path_scopes }) => [number, path_scopes]),
		);
	});

	test("reuses historical package numbers when other folders become clean", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const initial_findings = [
			...finding_factory.indexed("src/a/file-{index}.ts", 10, 1, "folder"),
			...finding_factory.indexed("src/b/file-{index}.ts", 10, 1, "folder"),
			...finding_factory.indexed("src/c/file-{index}.ts", 10, 1, "folder"),
			...finding_factory.indexed("src/d/file-{index}.ts", 10, 1, "folder"),
		];
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const initial_plan = planner.plan(initial_findings, [], 4, 10);
		const previous_assignments = initial_plan.packages.map(({ number, files, path_scopes }) => ({
			package_number: number,
			files,
			path_scopes,
		}));
		const active_findings = initial_findings.filter((violation) => {
			return violation.file().startsWith("src/b/") || violation.file().startsWith("src/d/");
		});
		const next_planner = new AgentPackagePlanner("/project", new NodePathAdapter(), previous_assignments);
		const next_plan = next_planner.plan(active_findings, [], 4, 10);

		const package_numbers = next_plan.packages.map(({ number }) => number);
		const retained_history_numbers = package_numbers.filter((number) => number === 2 || number === 4);
		expect({
			package_count: next_plan.packages.length,
			retained_history_numbers,
			all_files_owned_once: next_plan.packages.flatMap(({ files }) => files).length === active_findings.length,
		}).toEqual({ package_count: 4, retained_history_numbers: [2, 4], all_files_owned_once: true });
	});

	test("emits one package for any nonempty finding set below the hidden minimum", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const violations = finding_factory.indexed("src/a.ts", 9, 1, "folder");
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan(violations, [], 4, 20);
		const packaged_findings = plan.packages.flatMap((agent_package) => agent_package.violations);

		expect({
			package_count: plan.packages.length,
			violations: packaged_findings.length,
			unresolved_constraints: plan.unresolved_partition_constraints,
		}).toEqual({ package_count: 1, violations: 9, unresolved_constraints: 0 });
	});
});
