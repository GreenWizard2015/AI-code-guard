import { PYTHON_LANGUAGE, TYPESCRIPT_CACHE_OWNER } from "src/constants";
import { LintFileName } from "src/core/context/lint_file_name";
import {
	PYTHON_RESTRICTIONS_DOCUMENT_NAME,
	TYPESCRIPT_RESTRICTIONS_DOCUMENT_NAME,
} from "src/core/support/task/constants";
import { TaskRuleLanguageGroups } from "src/core/support/task/reporting/task_rule_language_groups";
import { TaskIssueRuleSection } from "src/core/support/task/reporting/workspace/issues/task_issue_rule_section";
import type { AgentTaskPackageFindingRowsContext } from "src/core/support/task/reporting/workspace/task_selection/types";
import type { ViolationContract } from "src/reporting_protocols";
import type { AgentWorkPackage } from "src/task_selection_types";

/** Responsibilities: _diagnostic report_, _language policy links_. **/
export class AgentTaskPackageFindingRows {
	private readonly _context: AgentTaskPackageFindingRowsContext;

	/** Responsibilities: _rule issue details_. **/
	private rule_section(rule_id: string, rule_violations: readonly ViolationContract[]): string {
		const first_violation = rule_violations.values().next();
		if (first_violation.done) {
			return "";
		}
		const section = new TaskIssueRuleSection(
			{
				root: this._context.root,
				rule_id,
				first: first_violation.value,
				violations: rule_violations,
				documents: this._context.documents,
				file_io: this._context.file_io,
				boundary_failures: this._context.boundary_failures,
			},
			this._context.path_adapter,
		);
		return section.format();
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
	public finding_rows(violations: readonly ViolationContract[]): string[] {
		const language_groups = new TaskRuleLanguageGroups(violations);
		const grouped_violations = language_groups.grouped_violations();
		const ordered_groups = [...grouped_violations.entries()];
		ordered_groups.sort(([left], [right]) => left.localeCompare(right));
		const sections: string[] = [];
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
