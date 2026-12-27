import { PYTHON_LANGUAGE, TYPESCRIPT_CACHE_OWNER } from "src/constants";
import { LintFileName } from "src/core/context/lint_file_name";
import {
	PYTHON_RESTRICTIONS_DOCUMENT_NAME,
	TYPESCRIPT_RESTRICTIONS_DOCUMENT_NAME,
} from "src/core/support/task/constants";
import { TaskRuleLanguageGroups } from "src/core/support/task/reporting/task_rule_language_groups";
import { TaskIssueSourceFile } from "src/core/support/task/reporting/workspace/issues/task_issue_source_file";
import type { AgentTaskPackageFindingRowsContext } from "src/core/support/task/reporting/workspace/task_selection/types";
import type { ViolationContract } from "src/reporting_protocols";
import type { AgentWorkPackage } from "src/task_selection_types";

/** Responsibilities: _diagnostic report_, _language policy links_. **/
export class AgentTaskPackageFindingRows {
	private readonly _context: AgentTaskPackageFindingRowsContext;

	/** Responsibilities: _rule issue details_. **/
	private rule_section(rule_id: string, rule_violations: readonly ViolationContract[]): string {
		if (rule_violations.length === 0) {
			return "";
		}
		const problems = [...new Set(rule_violations.map((violation) => violation.message()))];
		const hints = [...new Set(rule_violations.map((violation) => violation.hint()))];
		const read_path = this._context.documents.rule_document_path(rule_id);
		return [
			`## ${rule_id}`,
			`Read \`${read_path}\`.`,
			`Problem: ${problems.join(" | ")}`,
			`Hint: ${hints.join(" | ")}`,
		].join("\n");
	}

	/** Responsibilities: _source grouping_. **/
	private finding_file_groups(violations: readonly ViolationContract[]): Map<string, ViolationContract[]> {
		const groups = new Map<string, ViolationContract[]>();
		for (const violation of violations) {
			const source_file = new TaskIssueSourceFile(
				this._context.root,
				violation.file(),
				this._context.file_io,
				this._context.boundary_failures,
				this._context.path_adapter,
			);
			const path = source_file.absolute_path();
			let group = groups.get(path);
			if (group === undefined) {
				group = [];
				groups.set(path, group);
			}
			group.push(violation);
		}
		return groups;
	}

	/** Responsibilities: _source section_. **/
	private source_file_rows(file: string, file_violations: ViolationContract[]): string[] {
		const source_file = new TaskIssueSourceFile(
			this._context.root,
			file,
			this._context.file_io,
			this._context.boundary_failures,
			this._context.path_adapter,
		);
		const rows = [`## ${file}`];
		for (const violation of file_violations.sort((left, right) => left.line() - right.line())) {
			rows.push(
				`- ${violation.rule_id()} | Line ${violation.line()}: ${source_file.source_line(violation.line())}`,
				`  - Problem: ${violation.message()}`,
				`  - Hint: ${violation.hint()}`,
			);
		}
		return [...rows, ""];
	}

	/** Responsibilities: _source sections_. **/
	private finding_file_rows(violations: readonly ViolationContract[]): string[] {
		const rows: string[] = ["## Findings by file", ""];
		const groups = this.finding_file_groups(violations);
		const entries = [...groups.entries()];
		const ordered_files = entries.sort(([left], [right]) => left.localeCompare(right));
		for (const [file, file_violations] of ordered_files) {
			rows.push(...this.source_file_rows(file, file_violations));
		}
		return rows;
	}

	/** Responsibilities: _package language classification_. **/
	private package_languages(agent_package: AgentWorkPackage): Set<string> {
		let source_files = agent_package.files;
		if (source_files.length === 0) {
			source_files = agent_package.violations.map((violation) => violation.file());
		}
		const languages = new Set<string>();
		for (const file of source_files) {
			const lint_file_name = new LintFileName(file);
			languages.add(lint_file_name.language());
		}
		return languages;
	}

	/** Responsibilities: _detail renderer setup_. **/
	public constructor(context: AgentTaskPackageFindingRowsContext) {
		this._context = context;
	}

	/** Responsibilities: _diagnostic grouping_. **/
	public finding_rows(rule_violations: readonly ViolationContract[]): string[] {
		const language_groups = new TaskRuleLanguageGroups(rule_violations);
		const grouped_violations = language_groups.grouped_violations();
		const ordered_groups = [...grouped_violations.entries()];
		ordered_groups.sort(([left], [right]) => left.localeCompare(right));
		const sections: string[] = [...this.finding_file_rows(rule_violations), "# diagnostics", ""];
		for (const [rule_id, rule_violations] of ordered_groups) {
			const section = this.rule_section(rule_id, rule_violations);
			if (section.length > 0) {
				sections.push(section);
			}
		}
		return sections;
	}

	/** Responsibilities: _language restriction rows_. **/
	public restriction_rows(agent_package: AgentWorkPackage): string[] {
		const languages = this.package_languages(agent_package);
		const rows = ["## Restrictions", "", "Follow the restrictions for each language represented in this package."];
		if (languages.has(TYPESCRIPT_CACHE_OWNER)) {
			rows.push(`- [TypeScript restrictions](../rules/${TYPESCRIPT_RESTRICTIONS_DOCUMENT_NAME})`);
		}
		if (languages.has(PYTHON_LANGUAGE)) {
			rows.push(`- [Python restrictions](../rules/${PYTHON_RESTRICTIONS_DOCUMENT_NAME})`);
		}
		return rows;
	}
}
