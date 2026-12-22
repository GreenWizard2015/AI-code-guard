import {
	AGENT_PACKAGE_NO_PACKAGES_MESSAGE,
} from "src/core/support/task/reporting/workspace/task_selection/constants";
import type { TestPathSyntaxContract } from "src/shared_services_protocols";
import type { AgentWorkPackage } from "src/task_selection_types";
import { TestPathKind } from "src/types";

/** Responsibilities: _package summary sections_, _package document links_. **/
export class AgentTaskPackageDocumentSections {
	private readonly _test_path_syntax: TestPathSyntaxContract;

	/** Responsibilities: _document section dependencies_. **/
	public constructor(
		test_path_syntax: TestPathSyntaxContract,
	) {
		this._test_path_syntax = test_path_syntax;
	}

	/** Responsibilities: _package summary rows_. **/
	public package_summary_rows(packages: readonly AgentWorkPackage[]): string[] {
		if (packages.length === 0) {
			return [AGENT_PACKAGE_NO_PACKAGES_MESSAGE];
		}
		const rows = [
			"| Package | Findings | Files counted | Production findings | Test findings | Production files | Test files |",
			"| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
		];
		for (const agent_package of packages) {
			const production_findings = agent_package.violations.filter((violation) => {
				return !this._test_path_syntax.classify(violation.file()).has(TestPathKind.TestFile);
			}).length;
			const test_findings = agent_package.violations.length - production_findings;
			const package_name = this.package_document_name(agent_package.number);
			rows.push(
				`| [${package_name}](${package_name}) | ${agent_package.violations.length} | ${agent_package.files.length} | ${production_findings} | ${test_findings} | ${agent_package.production_paths.length} | ${agent_package.test_paths.length} |`,
			);
		}
		return rows;
	}

	/** Responsibilities: _package document link target_. **/
	public package_document_name(package_number: number): string {
		return `agent-${String(package_number).padStart(2, "0")}.md`;
	}

}
