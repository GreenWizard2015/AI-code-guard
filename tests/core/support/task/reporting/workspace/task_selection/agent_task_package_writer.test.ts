import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { AgentTaskPackagePublication } from "src/core/support/task/reporting/workspace/task_selection/agent_task_package_publication";
import { AgentPackageAssignmentStore } from "src/core/support/task/reporting/workspace/task_selection/assignment/ownership/agent_package_assignment_store";
import { ViolationValue } from "src/model/violation_value";
import { NodePathAdapter } from "src/node_path_adapter";
import { FailingDirectorySwapIO } from "tests/bridge/ts/core/cache/failing_directory_swap_io";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";

describe("agent task package writer", () => {
	test("recovers existing folder ownership from package markdown", () => {
		const root = "/virtual/agent-package-legacy";
		const file_io = new InMemoryFileIO();
		const directory = join(root, ".ai-code-guard/agent-tasks");
		file_io.create_directory(directory);
		file_io
			.file(join(directory, "agent-02.md"))
			.write_text("# Agent task 02\n\n## Owned paths\n\n- `src/a/`\n\n## Findings\n");
		const assignment_store = new AgentPackageAssignmentStore(root, file_io, new NodePathAdapter());

		expect(assignment_store.previous_assignments()).toEqual([
			{ package_number: 2, files: [], path_scopes: ["src/a/"] },
		]);
	});

	test("keeps folder ownership in package markdown without writing a manifest", () => {
		const root = "/virtual/agent-package-writer";
		const workspace = join(root, ".ai-code-guard");
		const file_io = new InMemoryFileIO();
		file_io.create_directory(workspace);
		const writer = new AgentTaskPackagePublication(root, file_io, new NodePathAdapter(), new NodeCryptoAdapter());
		const findings = Array.from(
			{ length: 10 },
			(_unused, index) =>
				new ViolationValue({
					file: `src/previous-${index}.ts`,
					line: 1,
					message: `finding previous-${index}:1`,
					hint: "fix it",
					rule_id: "class-size",
					scope_category: "folder",
				}),
		);
		const plan = writer.publish({
			selected_findings: findings,
			snapshot_findings: findings,
			test_target_links: [],
			package_count: 1,
			batch_size: 20,
			deferred_findings: 0,
			suppressed_findings: 0,
		});
		const assignment_store = new AgentPackageAssignmentStore(root, file_io, new NodePathAdapter());
		const assignments = assignment_store.previous_assignments();
		const expected_assignments = plan.packages.map(({ number, files, path_scopes }) => ({
			package_number: number,
			files,
			path_scopes,
		}));
		const published_files = file_io.list_files(join(workspace, "agent-tasks"));

		expect(assignments).toEqual(expected_assignments);
		expect(Object.fromEntries(published_files.map((file) => [file, true]))).toEqual({
			"agent-01.md": true,
			"summary.md": true,
		});
	});

	test("keeps folder package numbers on an identical publication rerun", () => {
		const root = "/virtual/agent-package-stable-rerun";
		const file_io = new InMemoryFileIO();
		file_io.create_directory(join(root, ".ai-code-guard"));
		const writer = new AgentTaskPackagePublication(root, file_io, new NodePathAdapter(), new NodeCryptoAdapter());
		const selected_findings = [
			...Array.from(
				{ length: 10 },
				(_unused, index) =>
					new ViolationValue({
						file: `src/a/file-${index}.ts`,
						line: 1,
						message: `a-${index}`,
						hint: "fix it",
						rule_id: "class-size",
						scope_category: "folder",
					}),
			),
			...Array.from(
				{ length: 10 },
				(_unused, index) =>
					new ViolationValue({
						file: `src/b/file-${index}.ts`,
						line: 1,
						message: `b-${index}`,
						hint: "fix it",
						rule_id: "class-size",
						scope_category: "folder",
					}),
			),
		];
		const request = {
			selected_findings,
			snapshot_findings: selected_findings,
			test_target_links: [],
			package_count: 2,
			batch_size: 10,
			deferred_findings: 0,
			suppressed_findings: 0,
		};
		const first_plan = writer.publish(request);
		const repeated_plan = writer.publish(request);
		const first_ownership = first_plan.packages.map(({ number, path_scopes }) => [number, path_scopes]);
		const repeated_ownership = repeated_plan.packages.map(({ number, path_scopes }) => [number, path_scopes]);

		expect(repeated_ownership).toEqual(first_ownership);
	});

	test("reassigns a cleaned folder and keeps active ownership", () => {
		const root = "/virtual/agent-package-clean-scope";
		const file_io = new InMemoryFileIO();
		file_io.create_directory(join(root, ".ai-code-guard"));
		const writer = new AgentTaskPackagePublication(root, file_io, new NodePathAdapter(), new NodeCryptoAdapter());
		const first_findings = [
			...Array.from(
				{ length: 10 },
				(_unused, index) =>
					new ViolationValue({
						file: `src/a/file-${index}.ts`,
						line: 1,
						message: `a-${index}`,
						hint: "fix it",
						rule_id: "class-size",
						scope_category: "folder",
					}),
			),
			...Array.from(
				{ length: 10 },
				(_unused, index) =>
					new ViolationValue({
						file: `src/b/file-${index}.ts`,
						line: 1,
						message: `b-${index}`,
						hint: "fix it",
						rule_id: "class-size",
						scope_category: "folder",
					}),
			),
		];
		writer.publish({
			selected_findings: first_findings,
			snapshot_findings: first_findings,
			test_target_links: [],
			package_count: 2,
			batch_size: 10,
			deferred_findings: 0,
			suppressed_findings: 0,
		});

		const only_b_findings = first_findings.filter((finding) => finding.file().startsWith("src/b/"));
		const clean_plan = writer.publish({
			selected_findings: only_b_findings,
			snapshot_findings: only_b_findings,
			test_target_links: [],
			package_count: 1,
			batch_size: 10,
			deferred_findings: 0,
			suppressed_findings: 0,
		});
		const returned_plan = writer.publish({
			selected_findings: [
				...only_b_findings,
				...first_findings.filter((finding) => finding.file().startsWith("src/a/")),
			],
			snapshot_findings: [
				...only_b_findings,
				...first_findings.filter((finding) => finding.file().startsWith("src/a/")),
			],
			test_target_links: [],
			package_count: 2,
			batch_size: 10,
			deferred_findings: 0,
			suppressed_findings: 0,
		});

		expect(clean_plan.packages.map(({ number, path_scopes }) => [number, path_scopes])).toEqual([[1, ["src/b/"]]]);
		expect(returned_plan.packages.map(({ number, path_scopes }) => [number, path_scopes])).toEqual([
			[1, ["src/b/"]],
			[2, ["src/a/"]],
		]);
	});

	test("preserves the old package set after a failed staged publication", () => {
		const root = "/virtual/agent-package-writer";
		const workspace = join(root, ".ai-code-guard");
		const file_io = new FailingDirectorySwapIO();
		file_io.create_directory(workspace);
		const previous_findings = Array.from(
			{ length: 10 },
			(_unused, index) =>
				new ViolationValue({
					file: `src/previous-${index}.ts`,
					line: 1,
					message: `previous-${index}`,
					hint: "fix it",
					rule_id: "class-size",
					scope_category: "folder",
				}),
		);
		const previous_request = {
			selected_findings: previous_findings,
			snapshot_findings: previous_findings,
			test_target_links: [],
			package_count: 1,
			batch_size: 10,
			deferred_findings: 0,
			suppressed_findings: 0,
		};
		const previous_writer = new AgentTaskPackagePublication(
			root,
			file_io,
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
		);
		previous_writer.publish(previous_request);
		const next_findings = Array.from(
			{ length: 10 },
			(_unused, index) =>
				new ViolationValue({
					file: `src/next-${index}.ts`,
					line: 1,
					message: `next-${index}`,
					hint: "fix it",
					rule_id: "class-size",
					scope_category: "folder",
				}),
		);
		const next_request = { ...previous_request, selected_findings: next_findings, snapshot_findings: next_findings };
		const writer = new AgentTaskPackagePublication(root, file_io, new NodePathAdapter(), new NodeCryptoAdapter());
		file_io.arm_staging_failure();
		expect(() => writer.publish(next_request)).toThrow("Simulated staged directory swap failure.");
		expect({
			directory_exists: file_io.path_is_directory(join(workspace, "agent-tasks")),
			package_exists: file_io.file(join(workspace, "agent-tasks/agent-01.md")).path_exists(),
		}).toEqual({
			directory_exists: true,
			package_exists: true,
		});
	});
});
