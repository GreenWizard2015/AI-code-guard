import "src/core/project-context/lint_project_context_creator";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import "src/lint_stage_timer";
import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { TaskReporting } from "src/core/support/task/reporting/workspace/reports/documents/task_reporting";
import { TaskPublicationRecoveryTestFixtures } from "tests/bridge/ts/core/support/task-publication-recovery-test-fixtures";
import { TaskReportingMemoryFixture } from "tests/bridge/ts/core/support/task-reporting-memory-fixture";

describe("task publication recovery", () => {
	// Publication lock recovery.
	test("recovers an abandoned publication lock without spawning a process", () => {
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
		const workspace = join(_root, ".ai-code-guard");
		const lock = join(workspace, ".task-publication-lock");
		io.create_directory(lock);
		io.file(join(lock, "owner")).write_text("999999999\n\n");
		reporting.format([fixtures.violation("b.ts", 1, "unused-file")], options);
		const result = {
			lock_exists: io.file(lock).path_exists(),
			report: io.file(join(workspace, "report.md")).file_text(),
		};
		expect({ lock_exists: result.lock_exists, has_new_diagnostic: result.report.includes("unused-file") }).toEqual({
			lock_exists: false,
			has_new_diagnostic: true,
		});
	});

	test("recovers an ownerless lock left by interrupted acquisition", () => {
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
		const workspace = join(_root, ".ai-code-guard");
		const lock = join(workspace, ".task-publication-lock");
		io.create_directory(lock);
		reporting.format([fixtures.violation("b.ts", 1, "unused-file")], options);
		const result = {
			lock_exists: io.file(lock).path_exists(),
			report: io.file(join(workspace, "report.md")).file_text(),
		};
		expect(result).toEqual({ lock_exists: false, report: expect.stringContaining("unused-file") });
	});

	test("releases the publication lock when transaction directory creation fails", async () => {
		const fixtures = new TaskPublicationRecoveryTestFixtures(new TaskReportingMemoryFixture());
		const { workspace: fixture, lock_path: lock, options } = fixtures.create_temporary_directory_failure_fixture();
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
		const failure_message = await Promise.resolve()
			.then(() => reporting.format([fixtures.violation("a.ts", 1, "parse-error")], options))
			.then(
				() => "",
				(error: unknown) => String(error),
			);
		const lock_released_after_failure = !io.file(lock).path_exists();
		reporting.format([fixtures.violation("b.ts", 1, "unused-file")], options);
		const report = io.file(join(_root, ".ai-code-guard", "report.md")).file_text();
		const result = {
			directory_creation_failed: failure_message.includes("transaction directory creation failure"),
			lock_released_after_failure,
			lock_released_after_retry: !io.file(lock).path_exists(),
			published: report.includes("unused-file"),
		};
		expect(result).toEqual({
			directory_creation_failed: true,
			lock_released_after_failure: true,
			lock_released_after_retry: true,
			published: true,
		});
	});

	// Publication owner and journal validation.
	test("does not replace a live publication owner", () => {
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
		const workspace = join(_root, ".ai-code-guard");
		const previous = io.file(join(workspace, "report.md")).file_text();
		const lock = join(workspace, ".task-publication-lock");
		io.create_directory(lock);
		io.file(join(lock, "owner")).write_text(`${process.pid}\n\nactive-token\n`);
		expect(() => reporting.format([fixtures.violation("b.ts", 1, "unused-file")], options)).toThrow(
			"live or unverifiable",
		);
		expect({
			lock_exists: io.file(lock).path_exists(),
			report: io.file(join(workspace, "report.md")).file_text(),
			previous,
		}).toEqual({
			lock_exists: true,
			report: previous,
			previous,
		});
	});

	test("rejects a malformed abandoned journal without touching live artifacts", () => {
		const fixtures = new TaskPublicationRecoveryTestFixtures(new TaskReportingMemoryFixture());
		const fixture = fixtures.malformed_journal_fixture();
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
		const workspace = join(_root, ".ai-code-guard");
		const lock = join(workspace, ".task-publication-lock");
		const previous = io.file(join(workspace, "report.md")).file_text();
		const transaction_path = io.file(join(lock, "owner")).file_text().split("\n").slice(1, 2).join("");
		expect(() =>
			reporting.format([fixtures.violation("b.ts", 1, "unused-file")], {
				batch_size: 10,
				skip_review: false,
			}),
		).toThrow("journal is unavailable");
		expect({
			report_unchanged: io.file(join(workspace, "report.md")).file_text() === previous,
			lock_exists: io.file(lock).path_exists(),
			transaction_exists: io.file(transaction_path).path_exists(),
		}).toEqual({
			report_unchanged: true,
			lock_exists: true,
			transaction_exists: true,
		});
	});

	// Transaction path containment and symlink safety.
	test("rejects an abandoned transaction outside the workspace", () => {
		const fixtures = new TaskPublicationRecoveryTestFixtures(new TaskReportingMemoryFixture());
		const fixture = fixtures.outside_transaction_fixture();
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
		const workspace = join(_root, ".ai-code-guard");
		const previous_report = io.file(join(workspace, "report.md")).file_text();
		const outside_transaction = join(_root, "outside-transaction");
		const lock = join(workspace, ".task-publication-lock");

		expect(() => reporting.format([fixtures.violation("b.ts", 1, "unused-file")], options)).toThrow(
			"outside the workspace",
		);
		expect({
			report_unchanged: io.file(join(workspace, "report.md")).file_text() === previous_report,
			lock_exists: io.file(lock).path_exists(),
			recovery_exists: io.file(join(lock, "recovery")).path_exists(),
			outside_transaction_exists: io.file(outside_transaction).path_exists(),
		}).toEqual({
			report_unchanged: true,
			lock_exists: true,
			recovery_exists: false,
			outside_transaction_exists: true,
		});
	});

	test("rejects a nested sibling whose name only shares the transaction prefix", () => {
		const fixtures = new TaskPublicationRecoveryTestFixtures(new TaskReportingMemoryFixture());
		const fixture = fixtures.sibling_transaction_fixture();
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
		const unrelated_transaction = join(_root, ".ai-code-guard-task-container", "unrelated");
		const report_path = join(_root, ".ai-code-guard", "report.md");
		const report_existed_before = io.file(report_path).path_exists();

		expect(() => reporting.format([fixtures.violation("b.ts", 1, "unused-file")], options)).toThrow(
			"outside the workspace",
		);
		expect({
			report_unchanged: io.file(report_path).path_exists() === report_existed_before,
			unrelated_transaction_exists: io.file(unrelated_transaction).path_exists(),
			unrelated_journal_exists: io.file(join(unrelated_transaction, "journal")).path_exists(),
		}).toEqual({ report_unchanged: true, unrelated_transaction_exists: true, unrelated_journal_exists: true });
	});

	test("rejects a transaction root that is a symbolic link before recovery mutations", () => {
		const fixtures = new TaskPublicationRecoveryTestFixtures(new TaskReportingMemoryFixture());
		const fixture = fixtures.symlink_transaction_fixture();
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
		const outside = join(_root, "unrelated-transaction");
		const transaction_link = join(_root, ".ai-code-guard-task-link");
		const report_path = join(_root, ".ai-code-guard", "report.md");
		const report_existed_before = io.file(report_path).path_exists();

		expect(() => reporting.format([fixtures.violation("b.ts", 1, "unused-file")], options)).toThrow(
			"outside the workspace",
		);
		expect({
			report_unchanged: io.file(report_path).path_exists() === report_existed_before,
			link_exists: io.symbolic_link(transaction_link),
			outside_exists: io.file(outside).path_exists(),
			outside_journal_exists: io.file(join(outside, "journal")).path_exists(),
		}).toEqual({
			report_unchanged: true,
			link_exists: true,
			outside_exists: true,
			outside_journal_exists: true,
		});
	});
});
