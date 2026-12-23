import { RULE_DATA_BY_ID } from "constants/constants";
import type { DuplicateTypeShapesContract } from "src/analysis_protocols";
import {
	JEST_TEAR_DOWN_NAME,
	MAX_FUNCTION_LINES,
	PYTHON_ONLY_REFLECTIONS,
	PYTHON_REFLECTION_CALLS,
	PYTHON_TYPE_CALL,
} from "src/constants";
import { RULE_IDS } from "src/linting/constants";
import { PythonCodingIssueDiagnostics } from "src/linting/orchestration/runtime/python/coding_rules/python_coding_issue_diagnostics";
import { PythonCodingLineRules } from "src/linting/orchestration/runtime/python/coding_rules/python_coding_line_rules";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import { Syntax } from "src/parser/analysis/syntax";
import type { RuleContract } from "src/reporting_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import { RuleParameters } from "src/rule_parameters";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { TestPathSyntaxContract } from "src/shared_services_protocols";
import type { CodingRuleSourceData } from "src/source_types";
import { TypeScriptAstTypeNodeAdapter } from "src/type_script_ast_type_node_adapter";
import type { AstCodingIssue, NormalizedAstFile } from "src/types";
import type { AstCallableNode } from "src/types";
import { RuleParameterName } from "src/types";

/** Responsibilities: _Python source analysis_, _test issue classification_. **/
export class PythonCodingRuleSourceAnalysis {
	private readonly _source: CodingRuleSourceData;
	private readonly _rule_ids: ReadonlySet<string>;
	private readonly _duplicate_type_shapes: DuplicateTypeShapesContract;
	private readonly _fixture_names: ReadonlySet<string>;
	private readonly _stage_timer: LintStageTimerContract;
	private readonly _issue_diagnostics: PythonCodingIssueDiagnostics;

	/** Responsibilities: _fixture method diagnostics_. **/
	private fixture_method_issue(rule: RuleContract, method: AstCallableNode): ViolationContract[] {
		if (!this._fixture_names.has(method.identity.name)) {
			return [];
		}
		if (method.metrics.sloc <= MAX_FUNCTION_LINES) {
			return [];
		}
		return [rule.violation(this._source.file, method.identity.start + 1)];
	}

	/** Responsibilities: _Python source analysis initialization_. **/
	public constructor(
		source: CodingRuleSourceData,
		duplicate_type_shapes: DuplicateTypeShapesContract,
		test_path_syntax: TestPathSyntaxContract,
		stage_timer: LintStageTimerContract,
	) {
		this._source = source;
		this._rule_ids = new Set(RULE_DATA_BY_ID.keys());
		this._duplicate_type_shapes = duplicate_type_shapes;
		this._stage_timer = stage_timer;
		const python_test_skips = new Set([
			RULE_IDS.repeated_literal,
			RULE_IDS.callable_branch_count,
			RULE_IDS.hidden_global_state,
			RULE_IDS.temporal_coupling,
			RULE_IDS.duplicate_error_translation,
			RULE_IDS.retry_without_ownership,
		]);
		const test_only_kinds = new Set([
			RULE_IDS.python_test_assertion,
			RULE_IDS.exception_raising,
			RULE_IDS.python_test_subtest,
			RULE_IDS.test_order_dependency,
			RULE_IDS.test_type_check,
		]);
		this._fixture_names = new Set([
			"setUp",
			"asyncSetUp",
			JEST_TEAR_DOWN_NAME,
			"asyncTearDown",
			"setUpClass",
			"tearDownClass",
		]);
		this._issue_diagnostics = new PythonCodingIssueDiagnostics(
			source.file,
			test_path_syntax,
			python_test_skips,
			test_only_kinds,
			stage_timer,
		);
	}

	/** Responsibilities: _Python source line diagnostics_. **/
	public coding_issues(): ViolationContract[] {
		const violations: ViolationContract[] = [];
		const syntax = new Syntax(new TypeScriptAstTypeNodeAdapter());
		const coding_line_rules = new PythonCodingLineRules(
			PYTHON_REFLECTION_CALLS,
			PYTHON_ONLY_REFLECTIONS,
			PYTHON_TYPE_CALL,
			this._stage_timer,
		);
		for (const [line, text] of syntax.split_lines(this._source.text).entries()) {
			for (const kind of coding_line_rules.invalid_line_kinds(text)) {
				if (!this._rule_ids.has(kind)) {
					continue;
				}
				const rule = new DiagnosticRule(kind);
				violations.push(rule.violation(this._source.file, line + 1));
			}
		}
		return violations;
	}

	/** Responsibilities: _duplicate type shape diagnostics_. **/
	public shape_issues(ast: NormalizedAstFile): ViolationContract[] {
		const violations: ViolationContract[] = [];
		const rule = new DiagnosticRule(RULE_IDS.duplicate_type_shape);
		for (const duplicate of this._duplicate_type_shapes.python(ast.source.classes)) {
			violations.push(
				rule.parameterized_violation(
					this._source.file,
					duplicate.line,
					new RuleParameters(
						new Map<RuleParameterName, string>([[RuleParameterName.Names, duplicate.names.join(", ")]]),
					),
				),
			);
		}
		return violations;
	}

	/** Responsibilities: _test fixture complexity diagnostics_. **/
	public fixture_complexity_issues(): ViolationContract[] {
		return this._stage_timer.measure(`rule.${RULE_IDS.fixture_complexity}.python`, () => {
			const violations: ViolationContract[] = [];
			const rule = new DiagnosticRule(RULE_IDS.fixture_complexity);
			const ast = this._source.normalized_ast;
			const methods = ast.source.classes.flatMap((node) => node.structure.methods);
			for (const method of methods) {
				violations.push(...this.fixture_method_issue(rule, method));
			}
			return violations;
		});
	}

	/** Responsibilities: _per-file Python rules_. **/
	public python_issues(is_test_file: boolean): ViolationContract[] {
		const ast = this._source.normalized_ast;
		const fixtures: ViolationContract[] = [];
		if (is_test_file) {
			fixtures.push(...this.fixture_complexity_issues());
		}
		const shapes = this.shape_issues(ast);
		let coding_issues: readonly AstCodingIssue[] = [];
		if (ast.source.coding_issues !== undefined) {
			coding_issues = ast.source.coding_issues;
		}
		const syntax = this._issue_diagnostics.ast_issue_diagnostics(coding_issues);
		const parsed: ViolationContract[] = [];
		if (ast.source.parse_issues.length > 0) {
			parsed.push(...this.coding_issues());
		}
		return [...fixtures, ...shapes, ...syntax, ...parsed];
	}
}
