import { describe, expect, test } from "@jest/globals";
import { NodePathAdapter } from "src/node_path_adapter";
import { AgentPackagePlanner } from "src/core/support/task/reporting/workspace/task_selection/planning/agent_package_planner";
import { AgentPackagePlannerFindingFactory } from "tests/core/support/task/reporting/workspace/task_selection/agent_package_planner_finding_factory";

describe("agent package capacity independent of category", () => {
	test("counts production and test files toward capacity and retains all included-file findings", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const production_findings = Array.from({ length: 9 }, (_unused, index) => {
			return finding_factory.repeated(`src/production-${index}.ts`, 2, "project");
		}).flat();
		const test_findings = [
			...finding_factory.indexed("tests/test-high.test.ts", 2, 1, "project"),
			...finding_factory.indexed("tests/test-low.test.ts", 2, 1, "file"),
		];
		const violations = [...production_findings, ...test_findings];
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan(violations, [], 1, 10);
		const package_files = plan.packages.flatMap((agent_package) => agent_package.files);
		const package_production_files = plan.packages.flatMap((agent_package) => agent_package.production_paths);
		const package_test_files = plan.packages.flatMap((agent_package) => agent_package.test_paths);
		const packaged_findings = plan.packages.flatMap((agent_package) => agent_package.violations);
		const excluded_file_set = new Set(plan.excluded_findings.map((finding) => finding.file()));

		expect({
			package_count: plan.packages.length,
			owned_file_count: package_files.length,
			production_file_count: package_production_files.length,
			test_file_count: package_test_files.length,
			finding_count: packaged_findings.length,
			excluded_files: [...excluded_file_set],
		}).toEqual({
			package_count: 1,
			owned_file_count: 10,
			production_file_count: 9,
			test_file_count: 1,
			finding_count: 20,
			excluded_files: ["tests/test-low.test.ts"],
		});
	});

	test("drops excess files whole without category ranking", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const broad_scope = Array.from({ length: 10 }, (_unused, index) => {
			return finding_factory.repeated(`src/high-${index}.ts`, 2, "project");
		}).flat();
		const narrow_scope = [
			...finding_factory.indexed("src/low-a.ts", 3, 1, "file"),
			...finding_factory.indexed("src/low-b.ts", 3, 1, "file"),
		];
		const violations = [...broad_scope, ...narrow_scope];
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan(violations, [], 1, 10);
		const packaged_files = plan.packages.flatMap((agent_package) => agent_package.files);
		const excluded_paths = plan.excluded_findings.map((finding) => finding.file());
		const excluded_files = [...new Set(excluded_paths)];
		excluded_files.sort();

		expect({
			owned_file_count: packaged_files.length,
			selected_high_files: packaged_files.filter((file) => file.startsWith("src/high-")).length,
			selected_low_files: packaged_files.filter((file) => file.startsWith("src/low-")).length,
			excluded_finding_count: plan.excluded_findings.length,
			excluded_files,
		}).toEqual({
			owned_file_count: 10,
			selected_high_files: 10,
			selected_low_files: 0,
			excluded_finding_count: 6,
			excluded_files: ["src/low-a.ts", "src/low-b.ts"],
		});
	});

	test("chooses the same excluded files for the same input", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const broad_scope = Array.from({ length: 10 }, (_unused, index) => {
			return finding_factory.repeated(`src/high-${index}.ts`, 2, "project");
		}).flat();
		const narrow_scope = [
			...finding_factory.indexed("src/low-a.ts", 3, 1, "file"),
			...finding_factory.indexed("src/low-b.ts", 3, 1, "file"),
		];
		const violations = [...broad_scope, ...narrow_scope];
		const first_planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const second_planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const first_plan = first_planner.plan(violations, [], 1, 10);
		const second_plan = second_planner.plan(violations, [], 1, 10);
		const first_excluded_files = first_plan.excluded_findings.map((finding) => finding.file());
		const second_excluded_files = second_plan.excluded_findings.map((finding) => finding.file());
		first_excluded_files.sort();
		second_excluded_files.sort();

		expect(first_excluded_files).toEqual(second_excluded_files);
	});

	test("retains every finding from each selected file", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const broad_scope = Array.from({ length: 10 }, (_unused, index) => {
			return finding_factory.repeated(`src/high-${index}.ts`, 2, "project");
		}).flat();
		const narrow_scope = [
			...finding_factory.indexed("src/low-a.ts", 3, 1, "file"),
			...finding_factory.indexed("src/low-b.ts", 3, 1, "file"),
		];
		const violations = [...broad_scope, ...narrow_scope];
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan(violations, [], 1, 10);
		const packaged_findings_by_file = new Map<string, number>();
		for (const agent_package of plan.packages) {
			for (const finding of agent_package.violations) {
				const current_count = packaged_findings_by_file.get(finding.file()) ?? 0;
				packaged_findings_by_file.set(finding.file(), current_count + 1);
			}
		}
		const included_files_are_complete = plan.packages.every((agent_package) => {
			return agent_package.files.every((file) => {
				const expected_count = violations.filter((finding) => finding.file() === file).length;
				return packaged_findings_by_file.get(file) === expected_count;
			});
		});

		expect(included_files_are_complete).toBe(true);
	});

	test("retains all findings from included linked and independent files", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const linked_findings = [
			...finding_factory.indexed("src/linked-a.ts", 4, 1, "project"),
			...finding_factory.indexed("src/linked-b.ts", 3, 1, "project"),
			...finding_factory.indexed("tests/linked.test.ts", 5, 1, "project"),
		];
		const independent_findings = Array.from({ length: 9 }, (_unused, index) => {
			return finding_factory.repeated(`src/independent-${index}.ts`, 2, "file");
		}).flat();
		const violations = [...linked_findings, ...independent_findings];
		const links = [{ test_file: "tests/linked.test.ts", production_files: ["src/linked-a.ts", "src/linked-b.ts"] }];
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan(violations, links, 2, 10);
		const packaged_file_findings = new Map<string, number>();
		for (const agent_package of plan.packages) {
			for (const finding of agent_package.violations) {
				const current_count = packaged_file_findings.get(finding.file()) ?? 0;
				packaged_file_findings.set(finding.file(), current_count + 1);
			}
		}
		const included_files_are_complete = plan.packages.every((agent_package) =>
			agent_package.files.every((file) => {
				const expected_count = violations.filter((finding) => finding.file() === file).length;
				return packaged_file_findings.get(file) === expected_count;
			}),
		);

		expect(included_files_are_complete).toBe(true);
	});


});
