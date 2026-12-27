import "src/core/project-context/lint_project_context_creator";
import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { TaskReporting } from "src/core/support/task/reporting/workspace/reports/documents/task_reporting";
import { ViolationValue } from "src/model/violation_value";
import { TaskReportingMemoryFixture } from "tests/bridge/ts/core/support/task-reporting-memory-fixture";
import { TaskReportingScenario } from "tests/core/support/task/reporting/workspace/task_reporting_scenario";

describe("agent package parameterized diagnostics", () => {
	test("writes the diagnostic identifier and rule documentation link", () => {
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
		reporting.format_agent_packages([new ViolationValue({
			file: "src/a.ts", line: 1, message: "message", hint: "hint", rule_id: "module-placement", scope_category: "folder",
		})], { batch_size: 10, skip_review: true, agent_mode: { package_count: 1, test_target_links: [], recommend_agents: false } });

		expect(fixture.task_text("agent-tasks/agent-01.md")).toContain("## module-placement");
	});

	test("keeps variable-dependent problem and hint variants in diagnostics", () => {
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
		const findings = [
			new ViolationValue({
				file: "src/a.ts",
				line: 1,
				message: "module-a (one, two) imported from importer-a",
				hint: "Move module-a with one, two to owner-a. Importers: importer-a.",
				rule_id: "module-placement",
				scope_category: "folder",
			}),
			new ViolationValue({
				file: "src/a.ts",
				line: 1,
				message: "module-b (three, four) imported from importer-b",
				hint: "Move module-b with three, four to owner-b. Importers: importer-b.",
				rule_id: "module-placement",
				scope_category: "folder",
			}),
		];
		reporting.format_agent_packages(findings, {
			batch_size: 10,
			skip_review: true,
			agent_mode: { package_count: 1, test_target_links: [], recommend_agents: false },
		});

		const package_document = fixture.task_text("agent-tasks/agent-01.md");
		expect({
			first_problem: package_document.includes("module-a (one, two) imported from importer-a"),
			second_problem: package_document.includes("module-b (three, four) imported from importer-b"),
			first_hint: package_document.includes("Move module-a with one, two to owner-a."),
			second_hint: package_document.includes("Move module-b with three, four to owner-b."),
		}).toEqual({ first_problem: true, second_problem: true, first_hint: true, second_hint: true });
	});
});
