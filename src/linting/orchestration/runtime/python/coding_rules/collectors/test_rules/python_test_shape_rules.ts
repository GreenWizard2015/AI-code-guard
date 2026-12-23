import {
	MAX_TESTS_PER_SUITE,
	MAX_TEST_LINES,
	MIN_TESTS_PER_SUITE,
	MIN_TEST_LINES,
	PYTHON_TESTCASE_BASE,
} from "src/constants";
import { PYTEST_FIXTURE_NAME, PYTHON_EXPAND_DECORATOR, PYTHON_TEST_CALLABLE_PREFIX } from "src/constants";
import type { PythonRuleInput } from "src/linting/types";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { PythonTestFrameworkIdentityContract } from "src/python_protocols";
import type { RuleContract, ViolationContract } from "src/reporting_protocols";
import { RuleParameters } from "src/rule_parameters";
import type { AstClassNode } from "src/types";
import type { AstCallableNode } from "src/types";
import { RuleParameterName } from "src/types";

/** Responsibilities: _test shape policy_, _suite size limits_, _suite count limits_. **/
export class PythonTestShapeRules {
	private readonly _input: PythonRuleInput;
	private readonly _framework_identity: PythonTestFrameworkIdentityContract;
	private readonly _inheritance_rule: RuleContract;
	private readonly _min_size_rule: RuleContract;
	private readonly _max_size_rule: RuleContract;
	private readonly _min_count_rule: RuleContract;
	private readonly _max_count_rule: RuleContract;

	/** Responsibilities: _test callable size diagnostics_. **/
	private append_test_size(test: AstCallableNode): void {
		const size = test.metrics.sloc;
		if (size < MIN_TEST_LINES) {
			this._input.violations.push(
				this._min_size_rule.violation(this._input.file_name.value(), test.identity.start + 1),
			);
		}
		if (size > MAX_TEST_LINES) {
			this._input.violations.push(
				this._max_size_rule.violation(this._input.file_name.value(), test.identity.start + 1),
			);
		}
	}

	/** Responsibilities: _test count diagnostic parameters_. **/
	private count_violation(rule: RuleContract, file_name: string, line: number, count: string): ViolationContract {
		return rule.parameterized_violation(
			file_name,
			line,
			new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, count]])),
		);
	}

	/** Responsibilities: _parameterized test case count_. **/
	private test_case_count(test_methods: AstCallableNode[]): number {
		return test_methods.reduce((count, method) => {
			if (!method.declaration.decorators.includes(PYTHON_EXPAND_DECORATOR)) {
				return count + 1;
			}
			return count + method.declaration.parameterized_case_count;
		}, 0);
	}

	/** Responsibilities: _class test count diagnostics_. **/
	private append_test_count(class_node: AstClassNode): void {
		const test_methods = class_node.structure.methods.filter(
			(node) =>
				node.identity.name.startsWith(PYTHON_TEST_CALLABLE_PREFIX) &&
				!node.declaration.decorators.includes(PYTEST_FIXTURE_NAME),
		);
		const test_count = this.test_case_count(test_methods);
		if (test_count === 0) {
			return;
		}
		const file_name = this._input.file_name.value();
		const line = class_node.identity.start + 1;
		const count = String(test_count);
		if (test_count < MIN_TESTS_PER_SUITE) {
			this._input.violations.push(this.count_violation(this._min_count_rule, file_name, line, count));
		}
		if (test_count > MAX_TESTS_PER_SUITE) {
			this._input.violations.push(this.count_violation(this._max_count_rule, file_name, line, count));
		}
	}

	/** Responsibilities: _unittest class identity_. **/
	private is_unittest_class(class_node: AstClassNode): boolean {
		let base_count = 0;
		let unittest_base = false;
		for (const base_class_name of class_node.structure.base_class_names) {
			base_count += 1;
			unittest_base = this._framework_identity.resolve(base_class_name) === PYTHON_TESTCASE_BASE;
		}
		return base_count === 1 && unittest_base;
	}

	/** Responsibilities: _test inheritance violations_. **/
	private append_inheritance(): void {
		for (const node of this._input.source.classes) {
			const has_test_method = node.structure.methods.some(
				(method) =>
					method.identity.name.startsWith(PYTHON_TEST_CALLABLE_PREFIX) &&
					!method.declaration.decorators.includes(PYTEST_FIXTURE_NAME),
			);
			if (has_test_method && !this.is_unittest_class(node)) {
				this._input.violations.push(
					this._inheritance_rule.violation(this._input.file_name.value(), node.identity.start + 1),
				);
			}
		}
	}

	/** Responsibilities: _module-level test shape violations_. **/
	private append_function_shape(): void {
		const { file_name, operations } = this._input;
		const rule = new DiagnosticRule("python-test-shape");
		for (const node of operations.functions) {
			const is_named_test = node.identity.name.startsWith(PYTHON_TEST_CALLABLE_PREFIX);
			const is_fixture = node.declaration.decorators.includes("fixture");
			if (is_named_test && !is_fixture) {
				this._input.violations.push(rule.violation(file_name.value(), node.identity.start + 1));
			}
		}
	}

	/** Responsibilities: _Python test rule initialization_. **/
	public constructor(input: PythonRuleInput, framework_identity: PythonTestFrameworkIdentityContract) {
		this._input = input;
		this._framework_identity = framework_identity;
		this._inheritance_rule = new DiagnosticRule("python-test-class-inheritance");
		this._min_size_rule = new DiagnosticRule("test-min-size");
		this._max_size_rule = new DiagnosticRule("test-max-size");
		this._min_count_rule = new DiagnosticRule("test-min-count");
		this._max_count_rule = new DiagnosticRule("test-max-count");
	}

	/** Responsibilities: _test size diagnostics_. **/
	public append_size_diagnostics(): void {
		const { classes } = this._input.source;
		for (const class_node of classes.filter((node) => this.is_unittest_class(node))) {
			for (const test of class_node.structure.methods.filter((node) =>
				node.identity.name.startsWith(PYTHON_TEST_CALLABLE_PREFIX),
			)) {
				if (!test.declaration.decorators.includes(PYTEST_FIXTURE_NAME)) {
					this.append_test_size(test);
				}
			}
		}
	}

	/** Responsibilities: _test count diagnostics_. **/
	public append_count_diagnostics(): void {
		for (const class_node of this._input.source.classes) {
			if (this.is_unittest_class(class_node)) {
				this.append_test_count(class_node);
			}
		}
	}

	/** Responsibilities: _test shape diagnostics_. **/
	public append_shape_diagnostics(): void {
		this.append_function_shape();
		this.append_inheritance();
	}
}
