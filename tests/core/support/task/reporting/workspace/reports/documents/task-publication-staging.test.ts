import "src/core/project-context/lint_project_context_creator";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import "src/lint_stage_timer";
import { join, resolve } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { TaskReporting } from "src/core/support/task/reporting/workspace/reports/documents/task_reporting";
import { ViolationValue } from "src/model/violation_value";
import { TaskPublicationFailureIO } from "tests/bridge/ts/core/support/report_publication_failure_io";
import { TaskReportingMemoryFixture } from "tests/bridge/ts/core/support/task-reporting-memory-fixture";

describe("task publication staging", () => {
	test("keeps the previous task when rule staging fails", () => {
		const fixture_factory = new TaskReportingMemoryFixture();
		const reporting_files = new Map([
			["a.ts", "const first = 1;\n"],
			["b.ts", "const first = 1;\n"],
		]);
		const fixture = fixture_factory.create(reporting_files);
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		fixture._documents.write_document("report", "previous report");
		expect(() =>
			reporting.format(
				[
					new ViolationValue({
						file: "a.ts",
						line: 1,
						message: "missing-rule message",
						hint: "missing-rule hint",
						rule_id: "missing-rule",
						scope_category: "file",
					}),
				],
				{
					batch_size: 10,
					skip_review: false,
				},
			),
		).toThrow("missing-rule");

		expect({
			report: fixture.task_text("report.md"),
		}).toEqual({
			report: "previous report\n",
		});
	});

	test("restores the previous report when report publication fails after replacement starts", () => {
		const fixture_factory = new TaskReportingMemoryFixture();
		const reporting_files = new Map([
			["a.ts", "const first = 1;\n"],
			["b.ts", "const first = 1;\n"],
		]);
		const fixture = fixture_factory.create(reporting_files);
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		reporting.format(
			[
				new ViolationValue({
					file: "a.ts",
					line: 1,
					message: "parse-error message",
					hint: "parse-error hint",
					rule_id: "parse-error",
					scope_category: "file",
				}),
			],
			{
				batch_size: 10,
				skip_review: false,
			},
		);
		const rules = fixture.task_path("rules");
		fixture._file_io.create_directory(rules);
		fixture._file_io.file(join(rules, "parse-error.md")).write_text("previous rule\n");
		const previous = [fixture.task_text("report.md"), fixture._file_io.file(join(rules, "parse-error.md")).file_text()];
		expect(() =>
			fixture._batch.replace({
				staged_rules: fixture.task_path("missing-staged-rules"),
				rule_ids: ["missing-rule"],
				documents: new Map(),
			}),
		).toThrow("File does not exist");
		expect([fixture.task_text("report.md"), fixture._file_io.file(join(rules, "parse-error.md")).file_text()]).toEqual(
			previous,
		);
	});

	test("restores every previous task document when report publication fails", () => {
		const fixture_factory = new TaskReportingMemoryFixture();
		const reporting_files = new Map([
			["a.ts", "const first = 1;\n"],
			["b.ts", "const first = 1;\n"],
		]);
		const fixture = fixture_factory.create_with_file_io_factory(reporting_files, (root, files) => {
			const absolute_files = new Map<string, string>();
			for (const [file, text] of files) {
				absolute_files.set(resolve(root, file), text);
			}
			const file_io = new TaskPublicationFailureIO(root);
			file_io.seed_files(absolute_files);
			return file_io;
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
		reporting.format(
			[
				new ViolationValue({
					file: "a.ts",
					line: 1,
					message: "parse-error message",
					hint: "parse-error hint",
					rule_id: "parse-error",
					scope_category: "file",
				}),
			],
			{
				batch_size: 10,
				skip_review: false,
			},
		);
		const previous = {
			report: fixture.task_text("report.md"),
		};
		fixture._file_io.fail_next_report_write();
		let current = previous;
		expect(() => {
			try {
				reporting.format(
					[
						new ViolationValue({
							file: "b.ts",
							line: 1,
							message: "unused-file message",
							hint: "unused-file hint",
							rule_id: "unused-file",
							scope_category: "file",
						}),
					],
					{
						batch_size: 10,
						skip_review: false,
					},
				);
			} finally {
				current = {
					report: fixture.task_text("report.md"),
				};
			}
		}).toThrow("Injected report publication failure");
		expect(current).toEqual(previous);
	});

	test("reports a failed rollback when publication and rules restoration fail", () => {
		const fixture_factory = new TaskReportingMemoryFixture();
		const fixture = fixture_factory.create_with_file_io_factory(
			new Map([
				["a.ts", "const first = 1;\n"],
				["b.ts", "const first = 1;\n"],
			]),
			(root, source_files) => {
				const file_io = new TaskPublicationFailureIO(root);
				const source_entries = [...source_files];
				const absolute_files = new Map(source_entries.map(([file, text]) => [resolve(root, file), text] as const));
				file_io.seed_files(absolute_files);
				return file_io;
			},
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
		const options = { batch_size: 10, skip_review: false } as const;
		const next_violation = new ViolationValue({
			file: "b.ts",
			line: 1,
			message: "unused-file message",
			hint: "unused-file hint",
			rule_id: "unused-file",
			scope_category: "file",
		});
		reporting.format(
			[
				new ViolationValue({
					file: "a.ts",
					line: 1,
					message: "parse-error message",
					hint: "parse-error hint",
					rule_id: "parse-error",
					scope_category: "file",
				}),
			],
			options,
		);
		fixture._file_io.fail_next_rules_restore();
		fixture._file_io.fail_next_report_write();

		expect(() => reporting.format([next_violation], options)).toThrow("TaskPublicationRollbackError");
		expect(fixture._file_io.file(fixture.task_path(".task-publication-lock")).path_exists()).toBe(true);
	});

	test("recovers a failed rollback on the next publication in the same process", () => {
		const fixture_factory = new TaskReportingMemoryFixture();
		const fixture = fixture_factory.create_with_file_io_factory(
			new Map([
				["a.ts", "const first = 1;\n"],
				["b.ts", "const first = 1;\n"],
			]),
			(root, source_files) => {
				const file_io = new TaskPublicationFailureIO(root);
				const source_entries = [...source_files];
				const absolute_files = new Map(source_entries.map(([file, text]) => [resolve(root, file), text] as const));
				file_io.seed_files(absolute_files);
				return file_io;
			},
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
		const options = { batch_size: 10, skip_review: false } as const;
		const next_violation = new ViolationValue({
			file: "b.ts",
			line: 1,
			message: "unused-file message",
			hint: "unused-file hint",
			rule_id: "unused-file",
			scope_category: "file",
		});
		reporting.format(
			[
				new ViolationValue({
					file: "a.ts",
					line: 1,
					message: "parse-error message",
					hint: "parse-error hint",
					rule_id: "parse-error",
					scope_category: "file",
				}),
			],
			options,
		);
		fixture._file_io.fail_next_rules_restore();
		fixture._file_io.fail_next_report_write();
		let rollback_error: unknown;
		try {
			reporting.format([next_violation], options);
		} catch (error) {
			rollback_error = error;
		}
		const publication_output = reporting.format([next_violation], options);

		expect({
			rollback_error,
			publication_output_has_total: publication_output.includes("Total issues: 1."),
			report_has_unused_file: fixture.task_text("report.md").includes("unused-file"),
			lock_exists: fixture._file_io.file(fixture.task_path(".task-publication-lock")).path_exists(),
		}).toMatchObject({
			rollback_error: { message: expect.stringContaining("TaskPublicationRollbackError") },
			publication_output_has_total: true,
			report_has_unused_file: true,
			lock_exists: false,
		});
	});
});
