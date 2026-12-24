import "src/core/project-context/lint_project_context_creator";
import "src/lint_stage_timer";
import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { TaskPublicationRecovery } from "src/core/support/task/publication/task_publication_recovery";
import { TaskPublicationLock } from "src/core/support/task/reporting/workspace/reports/documents/task_publication_lock";
import { TaskReporting } from "src/core/support/task/reporting/workspace/reports/documents/task_reporting";
import { TaskPublicationRecoveryScenario } from "tests/bridge/ts/core/support/task-publication-recovery-scenario";
import { TaskPublicationRecoveryTestFixtures } from "tests/bridge/ts/core/support/task-publication-recovery-test-fixtures";
import { TaskReportingMemoryFixture } from "tests/bridge/ts/core/support/task-reporting-memory-fixture";

describe("task publication transaction recovery", () => {
	test("restores committed documents after replacement failure", () => {
		const fixtures = new TaskPublicationRecoveryTestFixtures(new TaskReportingMemoryFixture());
		const fixture = fixtures.create_reporting_fixture();
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const scenario = new TaskPublicationRecoveryScenario(fixture, fixture._batch);
		const previous = scenario.prepare(reporting);
		expect(() => scenario.fail_replacement()).toThrow("missing-staged-rules");
		expect(scenario.documents()).toEqual(previous);
	});

	test("keeps committed documents when recovery cleans a partially deleted transaction", () => {
		const fixtures = new TaskPublicationRecoveryTestFixtures(new TaskReportingMemoryFixture());
		const fixture = fixtures.create_reporting_fixture();
		fixture._documents.write_document("report", "committed report\n");
		const { _root, _file_io: io } = fixture;
		const workspace = join(_root, ".ai-code-guard");
		const transaction = io.temporary_directory(_root, ".ai-code-guard-task-");
		io.file(join(transaction, "report.md")).write_text("old report\n");
		io.file(join(transaction, "journal")).write_text("committed\n0\nreport");
		const lock = fixtures.create_abandoned_lock(fixture, transaction);
		const publication_lock = new TaskPublicationLock({
			workspace_root: workspace,
			recovery: new TaskPublicationRecovery(fixture._documents, join(workspace, "rules"), io, fixture._path_adapter),
			file_io: io,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		publication_lock.acquire();
		const report = io.file(join(workspace, "report.md")).file_text();
		publication_lock.release();

		expect({
			report,
			transaction_exists: io.file(transaction).path_exists(),
			lock_exists: io.file(lock).path_exists(),
		}).toEqual({ report: "committed report\n", transaction_exists: false, lock_exists: false });
	});

	test("takes over a recovery claim abandoned by a dead recoverer", () => {
		const fixtures = new TaskPublicationRecoveryTestFixtures(new TaskReportingMemoryFixture());
		const fixture = fixtures.create_reporting_fixture();
		const { _root, _file_io: io } = fixture;
		const reporting = new TaskReporting(_root, {
			file_io: io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const options = { batch_size: 10, skip_review: false } as const;
		reporting.format([fixtures.violation("a.ts", 1, "parse-error")], options);
		const lock = fixtures.create_abandoned_lock(fixture, "");
		const claim = join(lock, "recovery");
		io.create_directory(claim);
		io.file(join(claim, "owner")).write_text("999999999\nold-token\n");
		reporting.format([fixtures.violation("b.ts", 1, "unused-file")], options);

		expect(io.file(lock).path_exists()).toBe(false);
		expect(io.file(join(_root, ".ai-code-guard", "report.md")).file_text()).toContain("unused-file");
	});

	test("restores the abandoned staged task before publishing the next report", () => {
		const fixtures = new TaskPublicationRecoveryTestFixtures(new TaskReportingMemoryFixture());
		const fixture = fixtures.create_reporting_fixture();
		const { _root, _file_io: io } = fixture;
		const reporting = new TaskReporting(_root, {
			file_io: io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const scenario = new TaskPublicationRecoveryScenario(fixture, fixture._batch);
		const previous = scenario.prepare(reporting);
		const workspace = join(_root, ".ai-code-guard");
		const recovery_lock = new TaskPublicationLock({
			workspace_root: workspace,
			recovery: new TaskPublicationRecovery(fixture._documents, join(workspace, "rules"), io, fixture._path_adapter),
			file_io: io,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		recovery_lock.acquire();
		const recovered = scenario.documents();
		recovery_lock.release();
		const output = reporting.format([fixtures.violation("b.ts", 1, "unused-file")], {
			batch_size: 10,
			skip_review: false,
		});

		expect({
			restored_documents: [...recovered],
			previous_documents: [...previous],
			output,
			report: fixture.task_text("report.md"),
			partial_rule_exists: io.file(join(workspace, "rules", "partial.md")).path_exists(),
			transaction_exists: io.list_entries(_root).some((entry) => entry.name.startsWith(".ai-code-guard-task-")),
		}).toEqual({
			restored_documents: [...previous],
			previous_documents: [...previous],
			output: expect.stringContaining("Total issues: 1."),
			report: expect.stringContaining("unused-file"),
			partial_rule_exists: false,
			transaction_exists: false,
		});
	});
});
