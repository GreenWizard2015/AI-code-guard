import "src/core/project-context/lint_project_context_creator";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import "src/lint_stage_timer";
import { describe, expect, test } from "@jest/globals";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { TaskReporting } from "src/core/support/task/reporting/workspace/reports/documents/task_reporting";
import { ViolationValue } from "src/model/violation_value";
import { TaskReportingMemoryFixture } from "tests/bridge/ts/core/support/task-reporting-memory-fixture";
import { TaskReportingScenario } from "tests/core/support/task/reporting/workspace/task_reporting_scenario";

describe("agent package task reporting", () => {
	test("writes only a summary when the selected category has no findings", () => {
		const scenario = new TaskReportingScenario(new TaskReportingMemoryFixture());
		const fixture = scenario.create_fixture(new Map<string, string>([["src/clean.ts", "const clean = true;\n"]]));
		const stale_package = fixture.task_path("agent-tasks/agent-01.md");
		fixture._file_io.create_directory(stale_package.slice(0, stale_package.lastIndexOf("/")));
		fixture._file_io.file(stale_package).write_text("stale");
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});

		reporting.format_agent_packages([], {
			batch_size: 10,
			skip_review: true,
			agent_mode: { package_count: 2, test_target_links: [], recommend_agents: false },
		});

		expect({
			no_package_created: !fixture._file_io.file(stale_package).path_exists(),
			summary_explains_empty_selection: fixture
				.task_text("agent-tasks/summary.md")
				.includes("No agent packages were created."),
		}).toEqual({ no_package_created: true, summary_explains_empty_selection: true });
	});

	test("keeps every finding from an included file in reports and packages", () => {
		const scenario = new TaskReportingScenario(new TaskReportingMemoryFixture());
		const fixture = scenario.create_fixture(new Map<string, string>([["src/a.ts", "const a = 1;\n"]]));
		const violations = Array.from({ length: 15 }, (_unused, index) => {
			return scenario.violation("src/a.ts", index + 1, "class-size");
		});
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});

		reporting.format_agent_packages(violations, {
			batch_size: 10,
			skip_review: true,
			agent_mode: { package_count: 1, test_target_links: [], recommend_agents: false },
		});

		const package_document = fixture.task_text("agent-tasks/agent-01.md");
		const summary = fixture.task_text("agent-tasks/summary.md");
		const packaged_findings = violations.filter((violation) => {
			return package_document.includes(`Line ${violation.line()}:`);
		});
		expect({
			one_package_written: fixture._file_io.file(fixture.task_path("agent-tasks/agent-01.md")).path_exists(),
			packaged_finding_count: packaged_findings.length,
			scope_category_counts: {
				file: packaged_findings.filter((finding) => finding.scope_category() === "file").length,
				folder: packaged_findings.filter((finding) => finding.scope_category() === "folder").length,
				project: packaged_findings.filter((finding) => finding.scope_category() === "project").length,
			},
			report_contains_diagnostic_details: fixture.task_text("report.md").includes("class-size message"),
			packaged_count_reported: summary.includes("Packaged findings: 15"),
			excluded_count_reported: summary.includes("Excluded from packages by capacity or linked constraints: 0"),
			requested_one_package: summary.includes("Created packages: 1"),
		}).toEqual({
			one_package_written: true,
			packaged_finding_count: 15,
			scope_category_counts: { file: 15, folder: 0, project: 0 },
			report_contains_diagnostic_details: true,
			packaged_count_reported: true,
			excluded_count_reported: true,
			requested_one_package: true,
		});
	});

	test("formats package findings by rule with source context and rule documentation", () => {
		const scenario = new TaskReportingScenario(new TaskReportingMemoryFixture());
		const fixture = scenario.create_fixture(new Map<string, string>([["src/a.ts", "const a = 1;\n"]]));
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		reporting.format_agent_packages([scenario.violation("src/a.ts", 1, "class-size")], {
			batch_size: 10,
			skip_review: true,
			agent_mode: { package_count: 1, test_target_links: [], recommend_agents: false },
		});

		const package_document = fixture.task_text("agent-tasks/agent-01.md");
		expect({
			findings_by_file_heading: package_document.includes("## Findings by file"),
			diagnostics_heading: package_document.includes("# diagnostics"),
			rule_document_link: package_document.includes(`Read \`${fixture.task_path("rules/typescript-class-size.md")}\``),
			file_heading: package_document.includes(`## ${fixture._root}/src/a.ts`),
			finding_row: package_document.includes("- class-size | Line 1: const a = 1;"),
			problem: package_document.includes("Problem: class-size message"),
			hint: package_document.includes("Hint: class-size hint"),
			old_batch_size_row: package_document.includes("Files counted toward --batch-size:"),
			restrictions_instruction: package_document.includes(
				"Follow the restrictions for each language represented in this package.",
			),
			typescript_restriction_link: package_document.includes(
				"[TypeScript restrictions](../rules/typescript-restrictions.md)",
			),
			python_restriction_link: package_document.includes("[Python restrictions]"),
			typescript_restrictions_copied: fixture
				.task_text("rules/typescript-restrictions.md")
				.includes("TypeScript restrictions"),
			python_restrictions_copied: fixture.task_text("rules/python-restrictions.md").includes("Python restrictions"),
		}).toEqual({
			findings_by_file_heading: true,
			diagnostics_heading: true,
			rule_document_link: true,
			file_heading: true,
			finding_row: true,
			problem: true,
			hint: true,
			old_batch_size_row: false,
			restrictions_instruction: true,
			typescript_restriction_link: true,
			python_restriction_link: false,
			typescript_restrictions_copied: true,
			python_restrictions_copied: true,
		});
	});

	test("links both language restrictions when a package contains both languages", () => {
		const scenario = new TaskReportingScenario(new TaskReportingMemoryFixture());
		const fixture = scenario.create_fixture(
			new Map<string, string>([
				["src/a.ts", "const a = 1;\n"],
				["src/b.py", "value = 1\n"],
			]),
		);
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		reporting.format_agent_packages(
			[scenario.violation("src/a.ts", 1, "class-size"), scenario.violation("src/b.py", 1, "class-size")],
			{
				batch_size: 10,
				skip_review: true,
				agent_mode: { package_count: 1, test_target_links: [], recommend_agents: false },
			},
		);

		const package_document = fixture.task_text("agent-tasks/agent-01.md");
		expect({
			typescript_link: package_document.includes("[TypeScript restrictions](../rules/typescript-restrictions.md)"),
			python_link: package_document.includes("[Python restrictions](../rules/python-restrictions.md)"),
		}).toEqual({ typescript_link: true, python_link: true });
	});

	test("--batch-size counts files in each package", () => {
		const scenario = new TaskReportingScenario(new TaskReportingMemoryFixture());
		const files = new Map<string, string>();
		for (let index = 0; index < 20; index += 1) {
			files.set(`src/file-${index}.ts`, "const value = 1;\n");
		}
		const file_paths = [...files.keys()];
		const violations = file_paths.map((file) => scenario.violation(file, 1, "class-size"));
		const fixture = scenario.create_fixture(files);
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		reporting.format_agent_packages(violations, {
			batch_size: 10,
			skip_review: true,
			agent_mode: { package_count: 2, test_target_links: [], recommend_agents: false },
		});
		const package_documents = [
			fixture.task_text("agent-tasks/agent-01.md"),
			fixture.task_text("agent-tasks/agent-02.md"),
		];
		expect({
			batch_size_row_removed: package_documents.every((document) => !document.includes("Files counted toward --batch-size:")),
			findings_by_file: package_documents.every((document) => document.includes("## Findings by file")),
			summary: fixture.task_text("agent-tasks/summary.md").includes("Created packages: 2"),
		}).toEqual({ batch_size_row_removed: true, findings_by_file: true, summary: true });
	});

	test("publishes every finding from the included files", () => {
		const scenario = new TaskReportingScenario(new TaskReportingMemoryFixture());
		const files = new Map<string, string>(
			Array.from({ length: 20 }, (_unused, index) => [`src/file-${index}.ts`, "const value = 1;\n"] as const),
		);
		const file_paths = [...files.keys()];
		const violations = file_paths.map((file) => scenario.violation(file, 1, "class-size"));
		const fixture = scenario.create_fixture(files);
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		reporting.format_agent_packages(violations, {
			batch_size: 10,
			skip_review: true,
			agent_mode: { package_count: 2, test_target_links: [], recommend_agents: false },
		});
		const package_documents = [
			fixture.task_text("agent-tasks/agent-01.md"),
			fixture.task_text("agent-tasks/agent-02.md"),
		];
		const all_findings_are_packaged = violations.every((violation) =>
			package_documents.some((document) => document.includes(`## ${fixture._root}/${violation.file()}`)),
		);
		expect(all_findings_are_packaged).toBe(true);
	});

	test("removes stale package files after publishing the current selection", () => {
		const scenario = new TaskReportingScenario(new TaskReportingMemoryFixture());
		const fixture = scenario.create_fixture(new Map<string, string>([["src/a.ts", "const a = 1;\n"]]));
		const stale_package = fixture.task_path("agent-tasks/agent-03.md");
		fixture._file_io.create_directory(stale_package.slice(0, stale_package.lastIndexOf("/")));
		fixture._file_io.file(stale_package).write_text("stale");
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});

		reporting.format_agent_packages([scenario.violation("src/a.ts", 1, "class-size")], {
			batch_size: 10,
			skip_review: true,
			agent_mode: { package_count: 2, test_target_links: [], recommend_agents: false },
		});

		expect(fixture._file_io.file(stale_package).path_exists()).toBe(false);
	});

	test.each([true, false])("prints the --agents recommendation only for default mode (%s)", (recommend_agents) => {
		const scenario = new TaskReportingScenario(new TaskReportingMemoryFixture());
		const fixture = scenario.create_fixture(new Map<string, string>([["src/a.ts", "const a = 1;\n"]]));
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const output = reporting.format_agent_packages([scenario.violation("src/a.ts", 1, "class-size")], {
			batch_size: 10,
			skip_review: true,
			agent_mode: { package_count: 1, test_target_links: [], recommend_agents },
		});

		expect(output.includes("rerun with --agents N to create multiple packages.")).toBe(recommend_agents);
	});

	test("reports complete package accounting metadata", () => {
		const scenario = new TaskReportingScenario(new TaskReportingMemoryFixture());
		const files = new Map<string, string>();
		for (let index = 0; index < 10; index += 1) {
			files.set(`src/file-${index}.ts`, "const value = 1;\n");
		}
		const file_paths = [...files.keys()];
		const violations = file_paths.map((file) => scenario.violation(file, 1, "class-size"));
		const fixture = scenario.create_fixture(files);
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		reporting.format_agent_packages(violations, {
			batch_size: 10,
			skip_review: true,
			agent_mode: { package_count: 2, test_target_links: [], recommend_agents: false },
		});
		const summary = fixture.task_text("agent-tasks/summary.md");
		const metadata = [
			"Packaged findings: 10",
			"Deferred findings: 0",
			"Suppressed findings: 0",
			"Files counted",
			"Production files",
			"Test files",
			"Excluded from packages by capacity or linked constraints: 0",
			"Unresolved partition constraints: 0",
		];
		expect(metadata.every((item) => summary.includes(item))).toBe(true);
	});
	test("publishes package documentation without a separate path list", () => {
		const scenario = new TaskReportingScenario(new TaskReportingMemoryFixture());
		const fixture = scenario.create_fixture(
			new Map<string, string>([
				["src/a.ts", "const a = 1;\n"],
				["docs/notes.md", "# Notes\n"],
				[".codex/private.ts", "const private_value = 1;\n"],
				[".git/config", "ignored\n"],
				["node_modules/pkg/index.js", "ignored\n"],
				["dist/build.js", "ignored\n"],
				["coverage/report.txt", "ignored\n"],
				[".ai-code-guard/private.md", "ignored\n"],
			]),
		);
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const violation = new ViolationValue({
			file: "src/a.ts",
			line: 1,
			message: "project finding",
			hint: "fix it",
			rule_id: "class-size",
			scope_category: "project",
		});

		reporting.format_agent_packages([violation], {
			batch_size: 10,
			skip_review: true,
			agent_mode: { package_count: 1, test_target_links: [], recommend_agents: false },
		});

		const package_document = fixture.task_text("agent-tasks/agent-01.md");
		expect({
			package_lists_owned_path: package_document.includes("- `src/a.ts`"),
		}).toEqual({ package_lists_owned_path: true });
	});
});
