import { PYTHON_UNITTEST_FRAMEWORK, TEST_PATH_SUFFIXES } from "src/constants";
import { PYTHON_INTEGRATION_IMPORT_ROOTS, RULE_IDS } from "src/linting/constants";
import { PythonTestHiddenOperations } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_hidden_operations";
import { PythonTestIntegrationUsage } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_integration_usage";
import { PythonTestMethodAssertions } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_method_assertions";
import { PythonTestProductionUsage } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_production_usage";
import { PythonTestShapeRules } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_shape_rules";
import type {
	PythonTestHiddenOperationsContract,
	PythonTestIntegrationUsageContract,
} from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/types";
import { PythonTestFrameworkIdentity } from "src/linting/orchestration/runtime/test-targets/python_test_framework_identity";
import type { PythonRuleInput } from "src/linting/types";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { PythonTestRuleCollectorContract } from "src/python_protocols";
import type { RuleContract } from "src/reporting_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { PythonImportSessionContract } from "src/source_protocols";
import { TestPathSyntax } from "src/test_path_syntax";
import type { NormalizedAstFile } from "src/types";
import { TestPathKind } from "src/types";

/** Responsibilities: _Python test assertion checks_, _production usage checks_. **/
export class PythonTestRuleCollector implements PythonTestRuleCollectorContract {
	private readonly _input: PythonRuleInput;
	private readonly _production_usage: PythonTestProductionUsage;
	private readonly _test_shape_rules: PythonTestShapeRules;
	private readonly _stage_timer: LintStageTimerContract;
	private readonly _integration_scope: TestPathSyntax;
	private readonly _integration_rule: RuleContract;
	private readonly _missing_import_rule: RuleContract;
	private readonly _hidden_operations: PythonTestHiddenOperationsContract;
	private readonly _project_sources: ReadonlyMap<string, NormalizedAstFile>;
	private readonly _project_source_texts: ReadonlyMap<string, string>;
	private readonly _import_session: PythonImportSessionContract;
	private readonly _framework_identity: PythonTestFrameworkIdentity;

	/** Responsibilities: _test integration usage construction_. **/
	private integration_usage(): PythonTestIntegrationUsageContract {
		return new PythonTestIntegrationUsage({
			source: {
				source_file: this._input.source_file,
				source_text: this._input.source.text,
				classes: this._input.source.classes,
				functions: this._input.source.functions,
				imports: this._input.source.python_imports,
			},
			project: {
				project_sources: this._project_sources,
				project_source_texts: this._project_source_texts,
				import_session: this._import_session,
			},
			analysis: {
				symbol_references: this._input.operations.symbol_references,
				path_syntax: this._integration_scope,
				framework_identity: this._framework_identity,
			},
		});
	}

	/** Responsibilities: _test integration marker diagnostics_. **/
	private append_integration_violations(usage: PythonTestIntegrationUsageContract): void {
		const file = this._input.file_name.value();
		const inside_tree = this._integration_scope.inside_integration_tree(file);
		const marker_imported_outside = usage.marker_imported() && !inside_tree;
		const misplaced_path = this._integration_scope.integration_path_misplaced(file);
		if (marker_imported_outside || misplaced_path) {
			this._input.violations.push(this._integration_rule.violation(file, 1));
		}
		const test_uses = usage.cases();
		for (const test_use of test_uses) {
			const has_no_integration = !test_use.has_integration_import;
			const is_test_case = test_use.is_test_case;
			const needs_marker = has_no_integration && is_test_case && inside_tree;
			if (needs_marker) {
				this._input.violations.push(this._missing_import_rule.violation(file, test_use.line));
			}
		}
	}

	/** Responsibilities: _integration test placement_. **/
	private append_integration_scope(): void {
		const stage_name = `rule.${RULE_IDS.e2e_scope}.python`;
		this._stage_timer.measure(stage_name, () => {
			const usage = this.integration_usage();
			this.append_integration_violations(usage);
		});
	}

	/** Responsibilities: _test file policy diagnostics_. **/
	private append_test_diagnostics(): void {
		this._test_shape_rules.append_size_diagnostics();
		this._test_shape_rules.append_count_diagnostics();
		this._test_shape_rules.append_shape_diagnostics();
		this._stage_timer.measure("rule.test-production-usage.python", () =>
			this._production_usage.append(this._production_usage.test_callables()),
		);
	}

	/** Responsibilities: _integration tree diagnostics_. **/
	private append_tree_diagnostics(file: string): void {
		if (!this._integration_scope.classify(file).has(TestPathKind.RootTestsFile)) {
			return;
		}
		this.append_integration_scope();
		if (this._integration_scope.classify(file).has(TestPathKind.TestFileName)) {
			this._stage_timer.measure(`rule.${RULE_IDS.test_hidden_operations}.python`, () =>
				this._input.violations.push(...this._hidden_operations.violations()),
			);
		}
	}

	/** Responsibilities: _test policy diagnostics_. **/
	private append_test_policy(): void {
		if (!this._input.file_name.test()) {
			return;
		}
		this.append_test_diagnostics();
	}

	/** Responsibilities: _initialization Python test rule_. **/
	public constructor(
		input: PythonRuleInput,
		stage_timer: LintStageTimerContract,
		project_sources: ReadonlyMap<string, NormalizedAstFile>,
		project_source_texts: ReadonlyMap<string, string>,
		import_session: PythonImportSessionContract,
	) {
		this._production_usage = new PythonTestProductionUsage(input);
		const framework_identity = new PythonTestFrameworkIdentity(
			input.source.reference_aliases,
			input.source.python_imports,
		);
		this._framework_identity = framework_identity;
		this._test_shape_rules = new PythonTestShapeRules(input, framework_identity);
		this._input = input;
		this._stage_timer = stage_timer;
		this._project_source_texts = project_source_texts;
		this._integration_scope = new TestPathSyntax(TEST_PATH_SUFFIXES, PYTHON_INTEGRATION_IMPORT_ROOTS, [
			...project_source_texts.keys(),
		]);
		this._integration_rule = new DiagnosticRule(RULE_IDS.e2e_scope);
		this._missing_import_rule = new DiagnosticRule(RULE_IDS.e2e_without_integration_import);
		this._hidden_operations = new PythonTestHiddenOperations(input);
		this._project_sources = project_sources;
		this._import_session = import_session;
	}

	/** Responsibilities: _Python test shape diagnostics_. **/
	public append_shape(): void {
		const file_name = this._input.file_name;
		const file = file_name.value();
		if (!file.endsWith(".py")) {
			return;
		}
		this.append_tree_diagnostics(file);
		this.append_test_policy();
	}

	/** Responsibilities: _aggregation assertion grouping complexity_. **/
	public append_assertions(): void {
		const { classes, python_imports } = this._input.source;
		const unittest_enabled = python_imports.some((item) => item.module === PYTHON_UNITTEST_FRAMEWORK);
		for (const node of classes) {
			for (const method of node.structure.methods) {
				const assertions = new PythonTestMethodAssertions(this._input, method);
				assertions.append_exception_bypass();
				if (unittest_enabled) {
					assertions.append_unittest_assertions();
				}
			}
		}
	}
}
