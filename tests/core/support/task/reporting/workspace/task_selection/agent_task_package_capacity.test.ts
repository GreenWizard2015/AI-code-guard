import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodePathAdapter } from "src/node_path_adapter";
import { AgentTaskPackagePublication } from "src/core/support/task/reporting/workspace/task_selection/agent_task_package_publication";
import { ViolationValue } from "src/model/violation_value";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { AgentTaskPackageCapacityFixture } from "tests/core/support/task/reporting/workspace/task_selection/agent_task_package_capacity_fixture";

describe("agent task package capacity", () => {
	test("limits package file count and retains selected findings", () => {
		const fixture = new AgentTaskPackageCapacityFixture(new InMemoryFileIO());
		fixture.create_workspace();
		const selected_findings = fixture.selected_findings();
		const root = fixture.root();
		const file_io = fixture.file_io();
		const writer = new AgentTaskPackagePublication(root, file_io, new NodePathAdapter(), new NodeCryptoAdapter());
		const plan = writer.publish({
			selected_findings,
			snapshot_findings: selected_findings,
			test_target_links: [],
			package_count: 1,
			batch_size: 10,
			deferred_findings: 0,
			suppressed_findings: 0,
		});
		const package_file_set = new Set(plan.packages.flatMap((agent_package) => agent_package.files));
		const package_file_names = [...package_file_set];
		expect({
			packaged_count: plan.packages.reduce((total, agent_package) => total + agent_package.violations.length, 0),
			package_file_count: package_file_names.length,
			within_file_capacity: plan.packages.every((agent_package) => agent_package.files.length <= 10),
		}).toEqual({
			packaged_count: 20,
			package_file_count: 10,
			within_file_capacity: true,
		});
	});

	test("keeps every finding for each packaged file", () => {
		const fixture = new AgentTaskPackageCapacityFixture(new InMemoryFileIO());
		fixture.create_workspace();
		const selected_findings = fixture.selected_findings();
		const root = fixture.root();
		const file_io = fixture.file_io();
		const writer = new AgentTaskPackagePublication(root, file_io, new NodePathAdapter(), new NodeCryptoAdapter());
		const plan = writer.publish({
			selected_findings,
			snapshot_findings: selected_findings,
			test_target_links: [],
			package_count: 1,
			batch_size: 10,
			deferred_findings: 0,
			suppressed_findings: 0,
		});
		const package_file_names = [...new Set(plan.packages.flatMap((agent_package) => agent_package.files))];
		const packaged_findings = plan.packages.flatMap((agent_package) => agent_package.violations);
		const every_packaged_file_is_complete = package_file_names.every(
			(file) => packaged_findings.filter((finding) => finding.file() === file).length === 2,
		);
		expect(every_packaged_file_is_complete).toBe(true);
	});

	test("excludes whole narrower-scope files when capacity is reached", () => {
		const fixture = new AgentTaskPackageCapacityFixture(new InMemoryFileIO());
		fixture.create_workspace();
		const selected_findings = fixture.selected_findings();
		const writer = new AgentTaskPackagePublication(
			fixture.root(),
			fixture.file_io(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
		);
		const plan = writer.publish({
			selected_findings,
			snapshot_findings: selected_findings,
			test_target_links: [],
			package_count: 1,
			batch_size: 10,
			deferred_findings: 0,
			suppressed_findings: 0,
		});
		const excluded_file_set = new Set(plan.excluded_findings.map((finding) => finding.file()));
		const excluded_files = [...excluded_file_set];
		excluded_files.sort();
		expect({ excluded_count: plan.excluded_findings.length, excluded_files }).toEqual({
			excluded_count: 4,
			excluded_files: ["src/capacity-low-0.ts", "src/capacity-low-1.ts"],
		});
	});

	test("reports selected, packaged, and excluded findings in package documents", () => {
		const fixture = new AgentTaskPackageCapacityFixture(new InMemoryFileIO());
		fixture.create_workspace();
		const selected_findings = fixture.selected_findings();
		const root = fixture.root();
		const workspace = fixture.workspace();
		const file_io = fixture.file_io();
		const writer = new AgentTaskPackagePublication(root, file_io, new NodePathAdapter(), new NodeCryptoAdapter());
		writer.publish({
			selected_findings,
			snapshot_findings: selected_findings,
			test_target_links: [],
			package_count: 1,
			batch_size: 10,
			deferred_findings: 0,
			suppressed_findings: 0,
		});
		const summary = file_io.file(join(workspace, "agent-tasks/summary.md")).file_text();
		const package_document = file_io.file(join(workspace, "agent-tasks/agent-01.md")).file_text();
		expect({
			selected_count: summary.includes("Selected findings: 24"),
			packaged_summary: summary.includes("Packaged findings: 20"),
			excluded_summary: summary.includes("Excluded from packages by capacity or linked constraints: 4"),
			package_document_contains_all_file_diagnostics: package_document.includes("Line 2:"),
		}).toEqual({
			selected_count: true,
			packaged_summary: true,
			excluded_summary: true,
			package_document_contains_all_file_diagnostics: true,
		});
	});

	test("publishes accounting when every selected linked group exceeds package capacity", () => {
		const fixture = new AgentTaskPackageCapacityFixture(new InMemoryFileIO());
		fixture.create_workspace();
		const selected_findings = [
			new ViolationValue({
				file: "src/oversized.ts",
				line: 1,
				message: "production finding",
				hint: "fix it",
				rule_id: "class-size",
				scope_category: "project",
			}),
			...Array.from(
				{ length: 10 },
				(_unused, index) =>
					new ViolationValue({
						file: `tests/oversized-${index}.test.ts`,
						line: 1,
						message: `test finding ${index}`,
						hint: "fix it",
						rule_id: "class-size",
						scope_category: "project",
					}),
			),
		];
		const test_target_links = Array.from({ length: 10 }, (_unused, index) => ({
			test_file: `tests/oversized-${index}.test.ts`,
			production_files: ["src/oversized.ts"],
		}));
		const writer = new AgentTaskPackagePublication(
			fixture.root(),
			fixture.file_io(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
		);
		const plan = writer.publish({
			selected_findings,
			snapshot_findings: selected_findings,
			test_target_links,
			package_count: 4,
			batch_size: 10,
			deferred_findings: 0,
			suppressed_findings: 0,
		});
		const summary = fixture.file_io().file(join(fixture.workspace(), "agent-tasks/summary.md")).file_text();

		expect({
			package_count: plan.packages.length,
			excluded_count: plan.excluded_findings.length,
			selected_count_reported: summary.includes("Selected findings: 11"),
			exclusion_count_reported: summary.includes("Excluded from packages by capacity or linked constraints: 11"),
			no_package_message_reported: summary.includes("No agent packages were created."),
		}).toEqual({
			package_count: 0,
			excluded_count: 11,
			selected_count_reported: true,
			exclusion_count_reported: true,
			no_package_message_reported: true,
		});
	});
});
