import "src/core/project-context/lint_project_context_creator";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import "src/lint_stage_timer";
import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { TaskReporting } from "src/core/support/task/reporting/workspace/reports/documents/task_reporting";
import { TaskWorkspace } from "src/core/task_workspace";
import { ViolationValue } from "src/model/violation_value";
import { TaskReportingMemoryFixture } from "tests/bridge/ts/core/support/task-reporting-memory-fixture";

describe("coding-lint task reporting files", () => {
	test("writes different hints beside their corresponding lines", () => {
		const fixture_builder = new TaskReportingMemoryFixture();
		const fixture = fixture_builder.create(
			new Map([
				["a.ts", "const first = 1;\n"],
				["b.ts", "const first = 1;\n"],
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
		reporting.format(
			[
				new ViolationValue({
					file: "a.ts",
					line: 1,
					message: "module-placement message",
					hint: "move a",
					rule_id: "module-placement",
					scope_category: "file",
				}),
				new ViolationValue({
					file: "b.ts",
					line: 1,
					message: "module-placement message",
					hint: "move b",
					rule_id: "module-placement",
					scope_category: "file",
				}),
			],
			{ batch_size: 10, skip_review: false },
		);
		const document = fixture.task_text("report.md");
		const first_line = document.indexOf("- Line 1: const first = 1;");
		expect({
			common_hint: document.indexOf("Hint: move a") < first_line,
			first_hint: document.split("Hint: move a").length - 1,
			second_hint: document.split("Hint: move b").length - 1,
		}).toEqual({ common_hint: false, first_hint: 1, second_hint: 1 });
	});

	test("clears stale task files", () => {
		const fixture_builder = new TaskReportingMemoryFixture();
		const fixture = fixture_builder.create(
			new Map([
				["a.ts", "const first = 1;\n"],
				["b.ts", "const first = 1;\n"],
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
		const rules = fixture.task_path("rules");
		fixture._file_io.create_directory(rules);
		fixture._file_io.file(join(rules, "stale.md")).write_text("stale");
		reporting.format([], { batch_size: 1, skip_review: false });
		expect(fixture._file_io.list_entries(rules)).toEqual([]);
	});

	/** Responsibilities: _surviving diagnostic reporting_, _missing source indication_. **/
	test("keeps surviving diagnostics when a source file disappears after analysis", () => {
		const fixture_builder = new TaskReportingMemoryFixture();
		const fixture = fixture_builder.create(
			new Map([
				["a.ts", "const first = 1;\n"],
				["b.ts", "const first = 1;\n"],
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
		fixture._file_io.file(join(fixture._root, "a.ts")).remove_file();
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
		const result = fixture.task_text("report.md");
		expect(result).toContain("(source unavailable)");
		expect(result).toContain("/b.ts");
	});

	/** Responsibilities: _selected rule reporting_, _file total preservation_. **/
	test("includes every rule in selected files without changing totals", () => {
		const fixture_builder = new TaskReportingMemoryFixture();
		const fixture = fixture_builder.create(
			new Map([
				["a.ts", "const first = 1;\n"],
				["b.ts", "const first = 1;\n"],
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
		const output = reporting.format(
			[
				new ViolationValue({
					file: "a.ts",
					line: 1,
					message: "parse-error message",
					hint: "parse-error hint",
					rule_id: "parse-error",
					scope_category: "file",
				}),
				new ViolationValue({
					file: "a.ts",
					line: 1,
					message: "unused-file message",
					hint: "unused-file hint",
					rule_id: "unused-file",
					scope_category: "file",
				}),
				new ViolationValue({
					file: "b.ts",
					line: 1,
					message: "parse-error message",
					hint: "parse-error hint",
					rule_id: "parse-error",
					scope_category: "file",
				}),
			],
			{ batch_size: 1, skip_review: false },
		);
		const result = { output, report: fixture.task_text("report.md") };
		expect({
			output: result.output.includes("Total files: 2."),
			unused: result.report.includes("Problem: unused-file message"),
		}).toEqual({ output: true, unused: true });
	});

	test("keeps every directory diagnostic in the task document", () => {
		const fixture_builder = new TaskReportingMemoryFixture();
		const fixture = fixture_builder.create(
			new Map([
				["source/a.ts", "const a = 1;\n"],
				["source/b.ts", "const b = 2;\n"],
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
		reporting.format(
			[
				new ViolationValue({
					file: "source",
					line: 1,
					message: "first directory problem",
					hint: "directory-min-size hint",
					rule_id: "directory-min-size",
					scope_category: "file",
				}),
				new ViolationValue({
					file: "source",
					line: 1,
					message: "second directory problem",
					hint: "directory-min-size hint",
					rule_id: "directory-min-size",
					scope_category: "file",
				}),
			],
			{ batch_size: 10, skip_review: true },
		);
		const issue_document = fixture.task_text("report.md");
		expect({
			first: issue_document.includes("Problem: first directory problem"),
			second: issue_document.includes("Problem: second directory problem"),
		}).toEqual({ first: true, second: true });
	});

	/** Responsibilities: _rule document copying_, _review instruction exclusion_. **/
	test("copies rule documents without copying the review instruction", () => {
		const fixture_builder = new TaskReportingMemoryFixture();
		const fixture = fixture_builder.create(new Map([["source.ts", "const result = 1;\n"]]));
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
					file: "source.ts",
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
		const result = {
			rule_document: fixture._file_io.file(fixture.task_path("rules/typescript-parse-error.md")).file_text(),
			agent_document: fixture._file_io.file(fixture.task_path("architecture-review-prompt.md")).path_exists(),
			report: fixture.task_text("report.md"),
		};
		expect({
			rule_document: result.rule_document.includes("# `parse-error`"),
			agent_document: result.agent_document,
			diagnostic_details: result.report.includes("## ") && result.report.includes("/source.ts"),
		}).toEqual({ rule_document: true, agent_document: false, diagnostic_details: true });
	});

	test("splits one shared rule's task diagnostics and document copies by source language", () => {
		const fixture_builder = new TaskReportingMemoryFixture();
		const fixture = fixture_builder.create(
			new Map([
				["source.ts", "const value: string = 'x';\n"],
				["source.py", "value: str = 'x'\n"],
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
		reporting.format(
			[
				new ViolationValue({
					file: "source.ts",
					line: 1,
					message: "missing explicit TypeScript return",
					hint: "explicit-return-type hint",
					rule_id: "explicit-return-type",
					scope_category: "file",
				}),
				new ViolationValue({
					file: "source.py",
					line: 1,
					message: "missing explicit Python return",
					hint: "explicit-return-type hint",
					rule_id: "explicit-return-type",
					scope_category: "file",
				}),
			],
			{ batch_size: 10, skip_review: true },
		);
		const result = {
			report: fixture.task_text("report.md"),
			rule_documents: fixture._file_io
				.list_entries(fixture.task_path("rules"))
				.map((entry) => ({ name: entry.name, is_file: entry.is_file }))
				.sort((first, second) => first.name.localeCompare(second.name)),
		};
		const expected_diagnostic_details = {
			typescript_heading: true,
			python_heading: true,
			typescript_rule_link: true,
			python_rule_link: true,
		};
		const expected_rule_documents = [
			{ name: "python-explicit-return-type.md", is_file: true },
			{ name: "python-restrictions.md", is_file: true },
			{ name: "typescript-explicit-return-type.md", is_file: true },
			{ name: "typescript-restrictions.md", is_file: true },
		];

		expect({
			diagnostic_details: {
				typescript_heading: result.report.includes("# explicit-return-type[typescript]"),
				python_heading: result.report.includes("# explicit-return-type[python]"),
				typescript_rule_link: result.report.includes("rules/typescript-explicit-return-type.md"),
				python_rule_link: result.report.includes("rules/python-explicit-return-type.md"),
			},
			report: [
				result.report.includes("`explicit-return-type[typescript]`"),
				result.report.includes("`explicit-return-type[python]`"),
			],
			rule_documents: result.rule_documents,
		}).toEqual({
			diagnostic_details: expected_diagnostic_details,
			report: [true, true],
			rule_documents: expected_rule_documents,
		});
	});

	test("writes unresolved review paths to issues", () => {
		const fixture_builder = new TaskReportingMemoryFixture();
		const fixture = fixture_builder.create(new Map([["source.ts", "const result = 1;\n"]]));
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const review = fixture.task_path("review");
		fixture._file_io.create_directory(review);
		fixture._file_io.file(join(review, "open.md")).write_text("confirmed architectural defect\n");
		reporting.format([], { batch_size: 10, skip_review: false });
		const issue_document = fixture.task_text("report.md");

		expect(issue_document).toContain("# Unresolved architecture review files");
		expect(issue_document).toContain("/.ai-code-guard/review/open.md");
	});

	test("archives resolved reviews during lint reporting and keeps open findings active", () => {
		const fixture_builder = new TaskReportingMemoryFixture();
		const fixture = fixture_builder.create(
			new Map([
				["a.ts", "const first = 1;\n"],
				["b.ts", "const first = 1;\n"],
			]),
		);
		const review_directory = fixture.task_path("review");
		const resolved_file = join(review_directory, "resolved.md");
		const open_file = join(review_directory, "open.md");
		fixture._file_io.create_directory(review_directory);
		fixture._file_io.file(resolved_file).write_text("Confirmed defect\nStatus: Resolved\n");
		fixture._file_io.file(open_file).write_text("Confirmed defect\nStatus: Open\n");
		const reporting = new TaskReporting(fixture._root, {
			file_io: fixture._file_io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});

		reporting.format([], { batch_size: 10, skip_review: true });

		expect({
			archived: fixture._file_io.file(fixture.task_path("resolved-review/resolved.md")).path_exists(),
			removed_from_active: !fixture._file_io.file(resolved_file).path_exists(),
			open_remains_active: fixture._file_io.file(open_file).path_exists(),
			lists_open_file: fixture.task_text("report.md").includes("/review/open.md"),
			omits_resolved_file: !fixture.task_text("report.md").includes("/review/resolved.md"),
		}).toEqual({
			archived: true,
			removed_from_active: true,
			open_remains_active: true,
			lists_open_file: true,
			omits_resolved_file: true,
		});
	});

	test("keeps the hook at its TypeScript source path", () => {
		const fixture_builder = new TaskReportingMemoryFixture();
		const fixture = fixture_builder.create(
			new Map([
				["a.ts", "const first = 1;\n"],
				["b.ts", "const first = 1;\n"],
			]),
		);
		const workspace = new TaskWorkspace(fixture._root, fixture._file_io, fixture._path_adapter);
		workspace.prepare_review();
		const result = fixture._file_io.file(fixture.task_path("agent-hooks.ts")).path_exists();
		expect(result).toBe(false);
	});
});
