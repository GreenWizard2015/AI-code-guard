import { join, resolve } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { TaskReporting } from "src/core/support/task/reporting/workspace/reports/documents/task_reporting";
import { ViolationValue } from "src/model/violation_value";
import type { ViolationContract } from "src/reporting_protocols";
import { TaskPublicationFailureIO } from "tests/bridge/ts/core/support/report_publication_failure_io";
import { TaskReportingMemoryFixture } from "tests/bridge/ts/core/support/task-reporting-memory-fixture";
import { PROJECT_ROOT } from "tests/core/constants";

describe("task reporting first publication", () => {
	test("publishes lint-only reports without review-agent templates", () => {
		const fixture_factory = new TaskReportingMemoryFixture();
		const files = new Map([
			["a.ts", "const first = 1;\n"],
			["b.ts", "const first = 1;\n"],
		]);
		const fixture = fixture_factory.create(files);
		fixture._file_io.remove_path(join(PROJECT_ROOT, "docs", "agent"));
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});

		const output = reporting.format([], { batch_size: 10, skip_review: false });

		expect(output).toContain("Report in file");
	});

	test("removes a first batch completely when report publication fails", () => {
		let io: TaskPublicationFailureIO | undefined;
		const fixture_factory = new TaskReportingMemoryFixture();
		const files = new Map([
			["a.ts", "const first = 1;\n"],
			["b.ts", "const first = 1;\n"],
		]);
		const violation: ViolationContract = new ViolationValue({
			file: "a.ts",
			line: 1,
			message: "parse-error message",
			hint: "parse-error hint",
			rule_id: "parse-error",
			scope_category: "file",
		});
		const fixture = fixture_factory.create_with_file_io_factory(files, (root, source_files) => {
			const absolute_files = new Map<string, string>();
			for (const [file, text] of source_files) {
				absolute_files.set(resolve(root, file), text);
			}
			io = new TaskPublicationFailureIO(root);
			io.seed_files(absolute_files);
			return io;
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
		if (io !== undefined) {
			io.fail_next_report_write();
		}
		expect(() => reporting.format([violation], { batch_size: 10, skip_review: false })).toThrow(
			"Injected report publication failure",
		);

		expect({
			report: fixture._file_io.file(fixture.task_path("report.md")).path_exists(),
			rule: fixture._file_io.file(fixture.task_path("rules/typescript-parse-error.md")).path_exists(),
		}).toEqual({
			report: false,
			rule: false,
		});
	});

	test("restores the previous report when replacement fails", () => {
		let io: TaskPublicationFailureIO | undefined;
		const fixture_factory = new TaskReportingMemoryFixture();
		const files = new Map([
			["a.ts", "const first = 1;\n"],
			["b.ts", "const first = 1;\n"],
		]);
		const violation: ViolationContract = new ViolationValue({
			file: "a.ts",
			line: 1,
			message: "parse-error message",
			hint: "parse-error hint",
			rule_id: "parse-error",
			scope_category: "file",
		});
		const fixture = fixture_factory.create_with_file_io_factory(files, (root, source_files) => {
			const absolute_files = new Map<string, string>();
			for (const [file, text] of source_files) {
				absolute_files.set(resolve(root, file), text);
			}
			io = new TaskPublicationFailureIO(root);
			io.seed_files(absolute_files);
			return io;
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
		fixture._documents.write_document("report", "old report");
		const rules = fixture.task_path("rules");
		fixture._file_io.create_directory(rules);
		fixture._file_io.file(join(rules, "old-rule.md")).write_text("old rule");
		if (io !== undefined) {
			io.fail_next_report_write();
		}

		expect(() => reporting.format([violation], { batch_size: 10, skip_review: false })).toThrow(
			"Injected report publication failure",
		);
		expect({
			report: fixture.task_text("report.md"),
			rule: fixture._file_io.file(join(rules, "old-rule.md")).file_text(),
		}).toEqual({
			report: "old report\n",
			rule: "old rule",
		});
	});
});
