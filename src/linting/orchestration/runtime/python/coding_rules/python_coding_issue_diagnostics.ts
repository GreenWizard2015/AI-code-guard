import { RULE_DATA_BY_ID } from "constants/constants";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { RULE_IDS } from "src/linting/constants";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { RuleContract, ViolationContract } from "src/reporting_protocols";
import { RuleParameters } from "src/rule_parameters";
import type { TestPathSyntaxContract } from "src/shared_services_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { AstCodingIssue } from "src/types";
import { RuleParameterName, TestPathKind } from "src/types";

/** Responsibilities: _Python AST issue diagnostics_, _test issue filtering_. **/
export class PythonCodingIssueDiagnostics {
	private readonly _source_file: string;
	private readonly _rule_ids: ReadonlySet<string>;
	private readonly _test_path_syntax: TestPathSyntaxContract;
	private readonly _python_test_skips: ReadonlySet<string>;
	private readonly _test_only_kinds: ReadonlySet<string>;
	private readonly _stage_timer: LintStageTimerContract;

	/** Responsibilities: _named issue materialization_. **/
	private append_named_issue(
		rule: RuleContract,
		named_issue: AstCodingIssue,
		parameter: RuleParameterName,
	): ViolationContract {
		return rule.parameterized_violation(
			this._source_file,
			named_issue.line + 1,
			new RuleParameters(new Map([[parameter, named_issue.name]])),
		);
	}

	/** Responsibilities: _module issue materialization_. **/
	private append_module_issue(rule: RuleContract, issue: AstCodingIssue): ViolationContract {
		const json_adapter = new NodeRuntimeAdapter();
		return rule.parameterized_violation(
			this._source_file,
			issue.line + 1,
			new RuleParameters(new Map([[RuleParameterName.Module, json_adapter.encode(issue.name)]])),
		);
	}

	/** Responsibilities: _special issue materialization_. **/
	private append_special_issue(special_issue: AstCodingIssue): ViolationContract[] {
		if (special_issue.kind === RULE_IDS.test_order_dependency) {
			const rule = new DiagnosticRule(special_issue.kind);
			return [this.append_named_issue(rule, special_issue, RuleParameterName.Name)];
		}
		if (special_issue.kind === RULE_IDS.module_api_adapter_protocol) {
			const rule = new DiagnosticRule(special_issue.kind);
			return [this.append_module_issue(rule, special_issue)];
		}
		return [];
	}

	/** Responsibilities: _AST issue materialization_. **/
	private append_issue(ast_issue: AstCodingIssue): ViolationContract[] {
		if (this.skip_issue(ast_issue) || !this._rule_ids.has(ast_issue.kind)) {
			return [];
		}
		const special_violations = this.append_special_issue(ast_issue);
		if (special_violations.length > 0) {
			return special_violations;
		}
		const rule = new DiagnosticRule(ast_issue.kind);
		return [rule.violation(this._source_file, ast_issue.line + 1)];
	}

	/** Responsibilities: _test issue suppression_. **/
	private test_issue_suppressed(issue_to_suppress: AstCodingIssue, python_test: boolean): boolean {
		if (issue_to_suppress.kind === RULE_IDS.module_api_adapter_protocol) {
			return python_test;
		}
		if (issue_to_suppress.kind === "assertion-in-test-function") {
			return true;
		}
		if (this._python_test_skips.has(issue_to_suppress.kind)) {
			return python_test;
		}
		if (issue_to_suppress.kind === RULE_IDS.exception_raising) {
			const source_path = this._test_path_syntax.classify(this._source_file);
			return !source_path.has(TestPathKind.TestFileName);
		}
		if (issue_to_suppress.kind === RULE_IDS.inline_generic_type) {
			return python_test;
		}
		return false;
	}

	/** Responsibilities: _AST issue diagnostic initialization_. **/
	public constructor(
		source_file: string,
		test_path_syntax: TestPathSyntaxContract,
		python_test_skips: ReadonlySet<string>,
		test_only_kinds: ReadonlySet<string>,
		stage_timer: LintStageTimerContract,
	) {
		this._source_file = source_file;
		this._rule_ids = new Set(RULE_DATA_BY_ID.keys());
		this._test_path_syntax = test_path_syntax;
		this._python_test_skips = python_test_skips;
		this._test_only_kinds = test_only_kinds;
		this._stage_timer = stage_timer;
	}

	/** Responsibilities: _test issue suppression_. **/
	public skip_issue(candidate_issue: AstCodingIssue): boolean {
		const python_test = this._test_path_syntax.classify(this._source_file).has(TestPathKind.TestFile);
		if (this.test_issue_suppressed(candidate_issue, python_test)) {
			return true;
		}
		if (candidate_issue.kind === RULE_IDS.assertion_outside_test) {
			return !python_test;
		}
		return this._test_only_kinds.has(candidate_issue.kind) && !python_test;
	}

	/** Responsibilities: _AST issue diagnostics_. **/
	public ast_issue_diagnostics(issues: readonly AstCodingIssue[]): ViolationContract[] {
		const diagnostics: ViolationContract[] = [];
		for (const coding_issue of issues) {
			const issue_diagnostics = this._stage_timer.measure(`rule.${coding_issue.kind}.python.postprocess`, () =>
				this.append_issue(coding_issue),
			);
			diagnostics.push(...issue_diagnostics);
		}
		return diagnostics;
	}
}
