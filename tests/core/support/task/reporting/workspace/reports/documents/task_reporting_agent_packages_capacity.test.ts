import "src/core/project-context/lint_project_context_creator";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import "src/lint_stage_timer";
import { describe, expect, test } from "@jest/globals";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { TaskReporting } from "src/core/support/task/reporting/workspace/reports/documents/task_reporting";
import { TaskReportingMemoryFixture } from "tests/bridge/ts/core/support/task-reporting-memory-fixture";
import { TaskReportingScenario } from "tests/core/support/task/reporting/workspace/task_reporting_scenario";

describe("agent package reporting capacity", () => {
	test("creates one package when a nonempty selection has fewer than ten findings", () => {
		const scenario = new TaskReportingScenario(new TaskReportingMemoryFixture());
		const fixture = scenario.create_fixture(new Map<string, string>([["src/a.ts", "const a = 1;\n"]]));
		const violation = scenario.violation("src/a.ts", 1, "class-size");
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});

		reporting.format_agent_packages([violation], {
			batch_size: 10,
			skip_review: true,
			agent_mode: { package_count: 3, test_target_links: [], recommend_agents: false },
		});

		expect({
			package_written: fixture._file_io.file(fixture.task_path("agent-tasks/agent-01.md")).path_exists(),
			finding_in_package: fixture.task_text("agent-tasks/agent-01.md").includes("Line 1: const a = 1;"),
			one_package_reported: fixture.task_text("agent-tasks/summary.md").includes("Created packages: 1"),
		}).toEqual({ package_written: true, finding_in_package: true, one_package_reported: true });
	});

	test("reports when no package can be created for an empty selection", () => {
		const scenario = new TaskReportingScenario(new TaskReportingMemoryFixture());
		const fixture = scenario.create_fixture(new Map<string, string>());
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const output = reporting.format_agent_packages([], {
			batch_size: 10,
			skip_review: true,
			agent_mode: { package_count: 3, test_target_links: [], recommend_agents: false },
		});

		expect(output.includes("No agent packages were created.")).toBe(true);
	});
});
