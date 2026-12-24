import { dirname, join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { TaskRuleDocumentation } from "src/core/support/task/reporting/task_rule_documentation";
import { TaskIssueDocument } from "src/core/support/task/reporting/workspace/issues/task_issue_document";
import { ViolationValue } from "src/model/violation_value";
import { NodePathAdapter } from "src/node_path_adapter";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { TaskIssueDocumentFixture } from "tests/bridge/ts/core/support/task/reporting/task_issue_document_fixture";

describe("task issue document in-memory IOContract", () => {
	test("uses shared rule documentation for a language-labeled diagnostic", () => {
		const root = "/virtual/task-issue-document-shared-rule";
		const crypto_adapter = new NodeCryptoAdapter();
		const fixture = new TaskIssueDocumentFixture(
			root,
			new InMemoryFileIO(),
			new NodePathAdapter(),
			crypto_adapter,
			crypto_adapter,
			new NodeRuntimeAdapter(),
		);
		const documentation = new TaskRuleDocumentation(root, fixture._file_io, fixture._path_adapter);

		expect(documentation.source_path("numeric-file-name[python]")).toBe(join(root, "docs/rules/numeric-file-name.md"));
	});

	test("renders source context and publishes its rule document virtually", () => {
		const root = "/virtual/task-issue-document";
		const crypto_adapter = new NodeCryptoAdapter();
		const fixture = new TaskIssueDocumentFixture(
			root,
			new InMemoryFileIO(),
			new NodePathAdapter(),
			crypto_adapter,
			crypto_adapter,
			new NodeRuntimeAdapter(),
		);
		fixture.prepare_files();
		const document = new TaskIssueDocument({
			root: root,
			documents: fixture._documents,
			batch: fixture._batch,
			documentation: new TaskRuleDocumentation(root, fixture._file_io, fixture._path_adapter),
			file_io: fixture._file_io,
			path_adapter: fixture._path_adapter,
		});
		document.write([fixture._violation], [], new Map([["report", "# Report\n"]]));
		const report_path = fixture._documents.path_for_document("report");
		expect({
			report: fixture._file_io.file(report_path).file_text(),
			published_rule: fixture._file_io
				.file(fixture._documents.rule_document_path("parse-error[typescript]"))
				.file_text(),
			staging_directories: fixture._file_io
				.list_entries(dirname(root))
				.filter((entry) => entry.name.startsWith("ai-code-guard-task-")),
		}).toEqual({
			report: expect.stringContaining("- Line 1: export const answer = 42;"),
			published_rule: "# Parse error\n",
			staging_directories: [],
		});
	});

	test("renders an explicit unavailable-source result after the source disappears", () => {
		const root = "/virtual/task-issue-document-missing-source";
		const crypto_adapter = new NodeCryptoAdapter();
		const fixture = new TaskIssueDocumentFixture(
			root,
			new InMemoryFileIO(),
			new NodePathAdapter(),
			crypto_adapter,
			crypto_adapter,
			new NodeRuntimeAdapter(),
			"src/removed.ts",
			false,
		);
		fixture.prepare_files();
		const document = new TaskIssueDocument({
			root: root,
			documents: fixture._documents,
			batch: fixture._batch,
			documentation: new TaskRuleDocumentation(root, fixture._file_io, fixture._path_adapter),
			file_io: fixture._file_io,
			path_adapter: fixture._path_adapter,
		});
		document.write(
			[
				new ViolationValue({
					file: fixture._violation.file(),
					line: fixture._violation.line(),
					message: "source disappeared before reporting",
					hint: fixture._violation.hint(),
					rule_id: fixture._violation.rule_id(),
					scope_category: fixture._violation.scope_category(),
				}),
			],
			[],
			new Map(),
		);

		expect(fixture._file_io.file(fixture._documents.path_for_document("report")).file_text()).toContain(
			"- Line 1: (source unavailable)",
		);
	});

	test("includes unresolved review paths after lint sections", () => {
		const root = "/virtual/task-issue-document-review";
		const crypto_adapter = new NodeCryptoAdapter();
		const fixture = new TaskIssueDocumentFixture(
			root,
			new InMemoryFileIO(),
			new NodePathAdapter(),
			crypto_adapter,
			crypto_adapter,
			new NodeRuntimeAdapter(),
		);
		fixture.prepare_files();
		const document = new TaskIssueDocument({
			root: root,
			documents: fixture._documents,
			batch: fixture._batch,
			documentation: new TaskRuleDocumentation(root, fixture._file_io, fixture._path_adapter),
			file_io: fixture._file_io,
			path_adapter: fixture._path_adapter,
		});
		document.write([fixture._violation], [".ai-code-guard/review/open-finding.md"], new Map());
		const report_text = fixture._file_io.file(fixture._documents.path_for_document("report")).file_text();

		expect(report_text).toContain("# Unresolved architecture review files\n- .ai-code-guard/review/open-finding.md");
	});
});
