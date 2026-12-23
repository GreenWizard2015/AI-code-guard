import { describe, expect, test } from "@jest/globals";
import { AgentPackagePlanner } from "src/core/support/task/reporting/workspace/task_selection/planning/agent_package_planner";
import { ViolationValue } from "src/model/violation_value";
import { NodePathAdapter } from "src/node_path_adapter";
import { AgentPackagePlannerFindingFactory } from "tests/core/support/task/reporting/workspace/task_selection/agent_package_planner_finding_factory";

describe("agent package planner", () => {
	test("emits the largest feasible package count up to the requested count and covers every finding once", () => {
		const violations = Array.from({ length: 39 }, (_unused, index) => {
			return new ViolationValue({
				file: `src/file-${index}.ts`,
				line: 1,
				message: `finding ${index}`,
				hint: "fix it",
				rule_id: "class-size",
				scope_category: "file",
			});
		});
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan(violations, [], 4, 20);
		const assigned = plan.packages.flatMap((agent_package) => agent_package.violations);
		const assigned_set = new Set(assigned);
		const package_file_counts = Object.fromEntries(
			plan.packages.map((agent_package, index) => [`package_${index + 1}`, agent_package.files.length]),
		);
		const assigned_file_counts = new Map<string, number>();
		for (const agent_package of plan.packages) {
			for (const file of agent_package.files) {
				assigned_file_counts.set(file, (assigned_file_counts.get(file) ?? 0) + 1);
			}
		}
		const assignment_counts = [...assigned_file_counts.values()];

		expect({
			package_count: plan.packages.length,
			package_file_counts,
			all_packages_within_file_capacity: Object.values(package_file_counts).every((count) => count <= 20),
			assigned_count: assigned.length,
			unique_assigned_count: assigned_set.size,
			unique_files_assigned_once: assignment_counts.every((count) => count === 1),
		}).toEqual({
			package_count: 4,
			package_file_counts: { package_1: 10, package_2: 10, package_3: 10, package_4: 9 },
			all_packages_within_file_capacity: true,
			assigned_count: violations.length,
			unique_assigned_count: violations.length,
			unique_files_assigned_once: true,
		});
	});

	test("creates the requested maximum number of packages with a partial final package", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const violations = Array.from({ length: 64 }, (_unused, index) => {
			return finding_factory.indexed(`src/file-${index}.ts`, 1, 1, "file");
		}).flat();
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan(violations, [], 15, 10);
		const package_sizes = plan.packages.map((agent_package) => agent_package.files.length);
		const packaged_findings = plan.packages.flatMap((agent_package) => agent_package.violations);

		expect({
			package_count: plan.packages.length,
			all_packages_within_limit: package_sizes.every((size) => size >= 1 && size <= 10),
			assigned_finding_count: packaged_findings.length,
			excluded_finding_count: plan.excluded_findings.length,
		}).toEqual({
			package_count: 15,
			all_packages_within_limit: true,
			assigned_finding_count: 64,
			excluded_finding_count: 0,
		});
	});

	test("does not emit empty packages when fewer files than requested packages exist", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const violations = finding_factory.indexed("src/only-{index}.ts", 3, 1, "file");
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan(violations, [], 15, 10);
		const package_sizes = plan.packages.map((agent_package) => agent_package.files.length);

		expect({
			package_count: plan.packages.length,
			first_package_size: package_sizes[0],
			second_package_size: package_sizes[1],
			third_package_size: package_sizes[2],
			assigned_finding_count: plan.packages.reduce(
				(total, agent_package) => total + agent_package.violations.length,
				0,
			),
		}).toEqual({
			package_count: 3,
			first_package_size: 1,
			second_package_size: 1,
			third_package_size: 1,
			assigned_finding_count: 3,
		});
	});

	test("balances file counts without using diagnostic categories", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const violations = [
			...finding_factory.indexed("src/high-{index}.ts", 10, 1, "project"),
			...finding_factory.indexed("src/low-{index}.ts", 10, 1, "file"),
		];
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan(violations, [], 2, 10);
		const package_distribution = plan.packages.map((agent_package) => ({
			file_count: agent_package.files.length,
			broad_scope_count: agent_package.violations.filter((finding) => finding.scope_category() === "project").length,
			narrow_scope_count: agent_package.violations.filter((finding) => finding.scope_category() === "file").length,
		}));

		expect(package_distribution.map(({ file_count }) => file_count)).toEqual([10, 10]);
	});

	test("keeps linked production and test findings independent when maximizing package count", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const violations = [
			...finding_factory.indexed("src/a.ts", 5, 1, "folder"),
			...finding_factory.indexed("src/b.ts", 5, 1, "folder"),
			...finding_factory.indexed("tests/a.test.ts", 40, 1, "folder"),
			...finding_factory.indexed("src/c.ts", 10, 1, "folder"),
		];
		const links = [{ test_file: "tests/a.test.ts", production_files: ["src/a.ts", "src/b.ts"] }];
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan(violations, links, 2, 10);

		const linked_files = ["src/a.ts", "src/b.ts", "tests/a.test.ts"];
		const linked_package_numbers = linked_files.map((file) => {
			const package_owner = plan.packages.find((agent_package) => agent_package.files.includes(file));
			if (package_owner === undefined) {
				return 0;
			}
			return package_owner.number;
		});
		const linked_package_number_set = new Set(linked_package_numbers);
		const linked_package_findings = plan.packages.flatMap((agent_package) => agent_package.violations);
		const linked_package_files = plan.packages.flatMap((agent_package) => agent_package.files);
		const linked_test_targets = plan.packages.flatMap((agent_package) => agent_package.test_target_links);
		expect({
			package_count: plan.packages.length,
			package_file_counts: plan.packages.map((agent_package) => agent_package.files.length),
			linked_files_have_independent_owners: linked_package_number_set.size > 1 && !linked_package_number_set.has(0),
			linked_production_count: linked_package_findings.filter((finding) => {
				return !finding.file().startsWith("tests/");
			}).length,
			linked_test_finding_count: linked_package_findings.filter((finding) => {
				return finding.file().startsWith("tests/");
			}).length,
			all_linked_files_assigned_once: linked_files.every(
				(file) => linked_package_files.filter((owned) => owned === file).length === 1,
			),
			linked_test_targets,
		}).toEqual({
			package_count: 2,
			package_file_counts: [2, 2],
			linked_files_have_independent_owners: true,
			linked_production_count: 20,
			linked_test_finding_count: 40,
			all_linked_files_assigned_once: true,
			linked_test_targets: expect.arrayContaining([{ test_file: "tests/a.test.ts", production_files: ["src/b.ts"] }]),
		});
	});

	test("compresses package-owned sibling files into disjoint folder scopes", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const violations = [
			...finding_factory.indexed("src/a/file-{index}.ts", 10, 1, "folder"),
			...finding_factory.indexed("src/b/file-{index}.ts", 10, 1, "folder"),
		];
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan(violations, [], 2, 10);

		expect(plan.packages.map((agent_package) => agent_package.path_scopes)).toEqual([["src/a/"], ["src/b/"]]);
	});

	test("splits an oversized folder across packages when needed to reach the requested count", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const violations = [
			...finding_factory.indexed("src/a/file-{index}.ts", 20, 1, "folder"),
			...finding_factory.indexed("src/b/file-{index}.ts", 20, 1, "folder"),
		];
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan(violations, [], 4, 10);

		expect({
			package_count: plan.packages.length,
			package_file_counts: Object.fromEntries(
				plan.packages.map((agent_package, index) => [`package_${index + 1}`, agent_package.files.length]),
			),
			within_capacity: plan.packages.every((agent_package) => agent_package.files.length <= 10),
		}).toEqual({
			package_count: 4,
			package_file_counts: { package_1: 10, package_2: 10, package_3: 10, package_4: 10 },
			within_capacity: true,
		});
	});

	test("keeps existing folder owners and package numbers when a new earlier-sorting folder appears", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const initial_findings = [
			...finding_factory.indexed("src/a/file-{index}.ts", 10, 1, "folder"),
			...finding_factory.indexed("src/b/file-{index}.ts", 10, 1, "folder"),
		];
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const initial_plan = planner.plan(initial_findings, [], 2, 10);
		const previous_assignments = initial_plan.packages.map(({ number, files, path_scopes }) => ({
			package_number: number,
			files,
			path_scopes,
		}));
		const next_findings = [
			...initial_findings,
			...finding_factory.indexed("src/0-new/file-{index}.ts", 10, 1, "folder"),
		];
		const next_planner = new AgentPackagePlanner("/project", new NodePathAdapter(), previous_assignments);
		const next_plan = next_planner.plan(next_findings, [], 3, 10);

		const package_folder_owners = Object.fromEntries(
			next_plan.packages.map(({ number, path_scopes }) => [`package_${number}`, path_scopes.join("")]),
		);
		expect(package_folder_owners).toEqual({
			package_1: "src/a/",
			package_2: "src/b/",
			package_3: "src/0-new/",
		});
	});
});
