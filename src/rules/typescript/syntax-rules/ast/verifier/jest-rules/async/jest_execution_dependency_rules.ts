import { JEST_SHARED_MUTATION_METHODS } from "src/constants";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { RuleContract } from "src/reporting_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import { RuleParameters } from "src/rule_parameters";
import { JestExecutionRegion } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/async/jest_execution_region";
import { JestModuleState } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/async/jest_module_state";
import type { JestExecutionDependencyOptions } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/async/types";
import type { JestAsyncAdapters } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/async/types";
import type { JestSuiteCollectorContract } from "src/testing_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import { RuleParameterName } from "src/types";
import type ts from "typescript";

/** Responsibilities: _test time dependencies_, _test execution order dependencies_. **/
export class JestExecutionDependencyRules {
	private readonly _file: string;
	private readonly _source_file: ts.SourceFile;
	private readonly _suite_collector: JestSuiteCollectorContract;
	private readonly _suite_tests: readonly ts.CallExpression[];
	private readonly _time_dependency_rule: RuleContract;
	private readonly _order_dependency_rule: RuleContract;
	private readonly _module_state: JestModuleState;
	private readonly _adapter_dependencies: TypeScriptAstAdapterDependencies;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _uncontrolled time identification_. **/
	private uncontrolled_time(node: ts.Node): boolean {
		if (this._expression_shape.is_new_expression(node)) {
			return node.expression.getText() === "Date";
		}
		if (!this._expression_shape.is_call_expression(node)) {
			return false;
		}
		const expression = node.expression.getText();
		return expression === "Date.now" || expression === "Math.random";
	}

	/** Responsibilities: _test state mutation collection_. **/
	private append_test_mutations(mutations: Map<string, number>, test: ts.CallExpression): void {
		this._suite_collector.with_callback(test, (callback) => {
			if (callback.body === undefined) {
				return;
			}
			for (const name of this._module_state.mutations(callback.body)) {
				const current_count = mutations.get(name);
				if (current_count === undefined) {
					mutations.set(name, 1);
					continue;
				}
				mutations.set(name, current_count + 1);
			}
		});
	}

	/** Responsibilities: _test time violations_. **/
	private append_timing_violations(test: ts.CallExpression, violations: ViolationContract[]): void {
		this._suite_collector.with_callback(test, (callback) => {
			if (callback.body === undefined) {
				return;
			}
			const region = new JestExecutionRegion(
				callback.body,
				(node) => {
					if (this.uncontrolled_time(node)) {
						const line = this._source_file.getLineAndCharacterOfPosition(node.getStart(this._source_file)).line + 1;
						violations.push(this._time_dependency_rule.violation(this._file, line));
					}
				},
				{
					declarations: {
						callables: this._adapter_dependencies.declarations.callables,
						members: this._adapter_dependencies.declarations.members,
					},
					expressions: this._adapter_dependencies.expressions,
					statements: {
						control: this._adapter_dependencies.statements.control,
						loops: this._adapter_dependencies.statements.loops,
					},
					traversal: this._adapter_dependencies.compiler.traversal,
				},
			);
			region.visit();
		});
	}

	/** Responsibilities: _test execution dependency setup_. **/
	public constructor(options: JestExecutionDependencyOptions) {
		const { file, source_file, suite_collector, suite_tests, bindings, ast } = options;
		this._file = file;
		this._source_file = source_file;
		this._suite_collector = suite_collector;
		this._suite_tests = suite_tests;
		this._time_dependency_rule = new DiagnosticRule("test-time-dependency");
		this._order_dependency_rule = new DiagnosticRule("test-order-dependency");
		this._adapter_dependencies = ast;
		this._expression_shape = ast.expressions.shape;
		this._module_state = new JestModuleState(
			JEST_SHARED_MUTATION_METHODS,
			bindings,
			{
				declarations: {
					callables: ast.declarations.callables,
					members: ast.declarations.members,
				},
				expressions: {
					shape: ast.expressions.shape,
					wrappers: ast.expressions.wrappers,
				},
				statements: {
					control: ast.statements.control,
					loops: ast.statements.loops,
				},
				traversal: ast.compiler.traversal,
			} satisfies JestAsyncAdapters,
			ast.compiler.compiler_semantics,
		);
	}

	/** Responsibilities: _test time dependency diagnostics_. **/
	public time_dependency_violations(): ViolationContract[] {
		const violations: ViolationContract[] = [];
		for (const test of this._suite_tests) {
			this.append_timing_violations(test, violations);
		}
		return violations;
	}

	/** Responsibilities: _test order dependency analysis_. **/
	public order_dependency_violations(): ViolationContract[] {
		this._module_state.declarations(this._source_file);
		const mutations = new Map<string, number>();
		for (const test of this._suite_tests) {
			this.append_test_mutations(mutations, test);
		}
		const violations: ViolationContract[] = [];
		for (const [name, count] of mutations) {
			if (count > 1) {
				violations.push(
					this._order_dependency_rule.parameterized_violation(
						this._file,
						1,
						new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Name, name]])),
					),
				);
			}
		}
		return violations;
	}
}
