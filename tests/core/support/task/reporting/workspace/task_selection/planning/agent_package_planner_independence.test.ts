import { describe, expect, test } from "@jest/globals";
import { AgentPackagePlanner } from "src/core/support/task/reporting/workspace/task_selection/planning/agent_package_planner";
import { NodePathAdapter } from "src/node_path_adapter";
import { AgentPackagePlannerFindingFactory } from "tests/core/support/task/reporting/workspace/task_selection/agent_package_planner_finding_factory";

describe("agent package planning independence", () => {
	test("maximizes independent packages instead of making test-target links hard ownership constraints", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const linked_findings = [
			...finding_factory.indexed("src/linked-a.ts", 4, 1, "project"),
			...finding_factory.indexed("src/linked-b.ts", 3, 1, "project"),
			...finding_factory.indexed("tests/linked.test.ts", 5, 1, "project"),
		];
		const independent_findings = Array.from({ length: 17 }, (_unused, index) => {
			return finding_factory.repeated(`src/independent-${index}.ts`, 2, "file");
		}).flat();
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const violations = [...linked_findings, ...independent_findings];
		const links = [{ test_file: "tests/linked.test.ts", production_files: ["src/linked-a.ts", "src/linked-b.ts"] }];
		const plan = planner.plan(violations, links, 2, 10);
		const package_file_counts = plan.packages.map((agent_package) => agent_package.files.length);

		expect({
			package_count: plan.packages.length,
			package_file_counts,
		}).toEqual({
			package_count: 2,
			package_file_counts: [10, 10],
		});
	});

	test("retains all findings with one owner across independent packages", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const linked_findings = [
			...finding_factory.indexed("src/linked-a.ts", 4, 1, "project"),
			...finding_factory.indexed("src/linked-b.ts", 3, 1, "project"),
			...finding_factory.indexed("tests/linked.test.ts", 5, 1, "project"),
		];
		const independent_findings = Array.from({ length: 17 }, (_unused, index) => {
			return finding_factory.repeated(`src/independent-${index}.ts`, 2, "file");
		}).flat();
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const violations = [...linked_findings, ...independent_findings];
		const links = [{ test_file: "tests/linked.test.ts", production_files: ["src/linked-a.ts", "src/linked-b.ts"] }];
		const plan = planner.plan(violations, links, 2, 10);
		const file_owner_counts = new Map<string, number>();
		for (const agent_package of plan.packages) {
			for (const file of agent_package.files) {
				file_owner_counts.set(file, (file_owner_counts.get(file) ?? 0) + 1);
			}
		}
		const file_owner_counts_by_file = [...file_owner_counts.values()];
		const packaged_findings = plan.packages.flatMap((agent_package) => agent_package.violations);

		expect({
			all_findings_retained: packaged_findings.length,
			no_findings_excluded: plan.excluded_findings.length,
			files_have_one_owner: file_owner_counts_by_file.every((count) => count === 1),
		}).toEqual({
			all_findings_retained: violations.length,
			no_findings_excluded: 0,
			files_have_one_owner: true,
		});
	});

	test("splits a transitive oversized test-target component into independent packages", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const linked_findings = [
			...finding_factory.indexed("src/linked.ts", 1, 1, "project"),
			...Array.from({ length: 10 }, (_unused, index) => {
				return finding_factory.indexed(`tests/linked-${index}.test.ts`, 1, 1, "project");
			}).flat(),
		];
		const independent_findings = Array.from({ length: 9 }, (_unused, index) => {
			return finding_factory.indexed(`src/independent-${index}.ts`, 1, 1, "file");
		}).flat();
		const links = Array.from({ length: 10 }, (_unused, index) => ({
			test_file: `tests/linked-${index}.test.ts`,
			production_files: ["src/linked.ts"],
		}));
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan([...linked_findings, ...independent_findings], links, 4, 10);
		const packaged_findings = plan.packages.flatMap((agent_package) => agent_package.violations);

		const actual_package_file_counts = plan.packages.map((agent_package) => agent_package.files.length);
		expect({
			package_count: plan.packages.length,
			five_files_in_each_package: actual_package_file_counts.every((file_count) => file_count === 5),
			packaged_findings: packaged_findings.length,
			excluded_findings: plan.excluded_findings.length,
		}).toEqual({ package_count: 4, five_files_in_each_package: true, packaged_findings: 20, excluded_findings: 0 });
	});

	test("selects production findings before linked test findings when capacity is constrained", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const linked_findings = [
			...finding_factory.indexed("src/narrow-scope.ts", 1, 1, "file"),
			...finding_factory.indexed("tests/linked.test.ts", 1, 1, "project"),
		];
		const production_findings = Array.from({ length: 9 }, (_unused, index) => {
			return finding_factory.repeated(`src/broad-scope-${index}.ts`, 1, "folder");
		}).flat();
		const violations = [...linked_findings, ...production_findings];
		const links = [{ test_file: "tests/linked.test.ts", production_files: ["src/narrow-scope.ts"] }];
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan(violations, links, 1, 10);
		const retained_production_files = plan.packages.flatMap((agent_package) => agent_package.production_paths);
		const retained_test_files = plan.packages.flatMap((agent_package) => agent_package.test_paths);
		const excluded_files = plan.excluded_findings.map((finding) => finding.file());

		expect({
			package_count: plan.packages.length,
			retained_production_files,
			retained_test_files,
			excluded_files,
		}).toEqual({
			package_count: 1,
			retained_production_files: [
				...Array.from({ length: 9 }, (_unused, index) => `src/broad-scope-${index}.ts`),
				"src/narrow-scope.ts",
			],
			retained_test_files: [],
			excluded_files: ["tests/linked.test.ts"],
		});
	});

	test("uses test findings as the package source when production findings are absent", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const test_findings = Array.from({ length: 10 }, (_unused, index) => {
			return finding_factory.indexed(`tests/fallback-${index}.test.ts`, 1, 1, "file");
		}).flat();
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan(test_findings, [], 1, 10);

		expect({
			package_count: plan.packages.length,
			selected_test_files: plan.packages.flatMap((agent_package) => agent_package.test_paths).length,
			selected_production_files: plan.packages.flatMap((agent_package) => agent_package.production_paths).length,
		}).toEqual({ package_count: 1, selected_test_files: 10, selected_production_files: 0 });
	});

	test("selects test files after the available production scope is filled", () => {
		const finding_factory = new AgentPackagePlannerFindingFactory();
		const production_findings = Array.from({ length: 10 }, (_unused, index) => {
			return finding_factory.indexed(`src/production-${index}.ts`, 1, 1, "file");
		}).flat();
		const test_findings = Array.from({ length: 3 }, (_unused, index) => {
			return finding_factory.indexed(`tests/fallback-${index}.test.ts`, 1, 1, "file");
		}).flat();
		const planner = new AgentPackagePlanner("/project", new NodePathAdapter());
		const plan = planner.plan([...production_findings, ...test_findings], [], 2, 10);

		expect({
			package_count: plan.packages.length,
			production_files: plan.packages.flatMap((agent_package) => agent_package.production_paths).length,
			test_files: plan.packages.flatMap((agent_package) => agent_package.test_paths).length,
			excluded_findings: plan.excluded_findings.length,
		}).toEqual({ package_count: 2, production_files: 10, test_files: 3, excluded_findings: 0 });
	});
});
