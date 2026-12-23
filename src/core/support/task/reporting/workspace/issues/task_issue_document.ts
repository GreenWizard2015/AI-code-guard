import type { SystemFailureClassificationContract } from "src/analysis_protocols";
import { TaskRuleLanguageGroups } from "src/core/support/task/reporting/task_rule_language_groups";
import { TaskIssueRuleSection } from "src/core/support/task/reporting/workspace/issues/task_issue_rule_section";
import { BoundaryFailureClassifier } from "src/io/boundary_failure_classifier";
import { SYSTEM_FAILURE_CODES } from "src/io/constants";
import type { IOContract } from "src/io/protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import type {
	TaskBatchReplacementContract,
	TaskIssueDocumentContract,
	TaskRuleDocumentationContract,
	TaskWorkspaceDocumentsContract,
} from "src/task_protocols";
import type { TaskWorkspaceDocument } from "src/task_types";
import type { TaskIssueDocumentOptions } from "src/task_types";

/** Responsibilities: _issue formatting_, _source context_. **/
export class TaskIssueDocument implements TaskIssueDocumentContract {
	private readonly _root: string;
	private readonly _documents: TaskWorkspaceDocumentsContract;
	private readonly _batch: TaskBatchReplacementContract;
	private readonly _documentation: TaskRuleDocumentationContract;
	private readonly _file_io: IOContract;
	private readonly _boundary_failures: SystemFailureClassificationContract;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _architecture review section_. **/
	private review_section(review_files: readonly string[]): string {
		if (review_files.length === 0) {
			return "";
		}
		const review_lines = ["# Unresolved architecture review files", ...review_files.map((file) => `- ${file}`)];
		return review_lines.join("\n");
	}

	/** Responsibilities: _rule sections composition_. **/
	private rule_section(rule_id: string, violations: readonly ViolationContract[]): string {
		const first_violation = violations.values().next();
		if (first_violation.done) {
			return "";
		}
		const section = new TaskIssueRuleSection(
			{
				root: this._root,
				rule_id,
				first: first_violation.value,
				violations,
				documents: this._documents,
				file_io: this._file_io,
				boundary_failures: this._boundary_failures,
			},
			this._path_adapter,
		);
		return section.format();
	}

	/** Responsibilities: _rule sections composition_. **/
	private rule_sections(groups: ReadonlyMap<string, readonly ViolationContract[]>): string {
		const ordered_groups = [...groups.entries()];
		ordered_groups.sort(([left], [right]) => left.localeCompare(right));
		const rendered_sections: string[] = [];
		for (const [rule_id, violations] of ordered_groups) {
			const section = this.rule_section(rule_id, violations);
			if (section.length > 0) {
				rendered_sections.push(section);
			}
		}
		return rendered_sections.join("\n\n");
	}

	/** Responsibilities: _report document update_. **/
	private updated_documents(
		rule_groups: ReadonlyMap<string, readonly ViolationContract[]>,
		architecture_review_files: readonly string[],
		documents: ReadonlyMap<TaskWorkspaceDocument, string>,
	): Map<TaskWorkspaceDocument, string> {
		const report_sections = [this.rule_sections(rule_groups), this.review_section(architecture_review_files)];
		const content = report_sections.filter((section) => section.length > 0).join("\n\n");
		const publication_documents = new Map(documents);
		if (content.length === 0) {
			return publication_documents;
		}
		const report = publication_documents.get("report") ?? "";
		const updated_report_sections = [report, content].filter((section) => section.length > 0);
		publication_documents.set("report", updated_report_sections.join("\n\n"));
		return publication_documents;
	}

	/** Responsibilities: _staged issue document publication_. **/
	private publish_documents(
		rule_ids: readonly string[],
		publication_documents: ReadonlyMap<TaskWorkspaceDocument, string>,
	): void {
		const staging_directory = this._file_io.temporary_directory(
			this._path_adapter.dirname(this._root),
			"ai-code-guard-task-",
		);
		const staged_rules = this._path_adapter.join(staging_directory, "rules");
		try {
			this._documentation.stage_rule_docs(rule_ids, staged_rules, this._documents);
			this._batch.replace({ staged_rules, rule_ids, documents: publication_documents });
		} finally {
			this._file_io.remove_path(staging_directory);
		}
	}

	/** Responsibilities: _initialization workspace paths task_. **/
	public constructor(options: TaskIssueDocumentOptions) {
		const { root, documents, batch, documentation, file_io, path_adapter } = options;
		this._root = root;
		this._documents = documents;
		this._batch = batch;
		this._documentation = documentation;
		this._file_io = file_io;
		this._path_adapter = path_adapter;
		this._boundary_failures = new BoundaryFailureClassifier(SYSTEM_FAILURE_CODES);
	}

	/** Responsibilities: _output formatting issue document_. **/
	public write(
		violations: readonly ViolationContract[],
		review_files: readonly string[],
		documents: ReadonlyMap<TaskWorkspaceDocument, string>,
	): void {
		const language_groups = new TaskRuleLanguageGroups(violations);
		const grouped_violations = language_groups.grouped_violations();
		const publication_documents = this.updated_documents(grouped_violations, review_files, documents);
		const rule_ids = [...grouped_violations.keys()];
		rule_ids.sort();
		this.publish_documents(rule_ids, publication_documents);
	}
}
