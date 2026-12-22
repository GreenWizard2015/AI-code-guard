import { JEST_DESCRIBE_NAME } from "src/constants";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstLoopStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { JestSuite } from "src/types";
import { JestSuiteCallNames } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_suite_call_names";
import type { CallableConsumer } from "src/runtime_types";
import type { JestSuiteCollectorContract, JestTestCallbackTraversal } from "src/testing_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type ts from "typescript";

/** Responsibilities: _Jest suite discovery_, _callback traversal_. **/
export class JestSuiteCollector implements JestSuiteCollectorContract {
	private readonly _describe_name: string;
	private readonly _call_names: JestSuiteCallNames;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _loop_statements: TypeScriptAstLoopStatementAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;

	/** Responsibilities: _suite callback traversal_. **/
	private register_suite(node: ts.CallExpression, active_suites: JestSuite[], suites: JestSuite[]): void {
		const suite: JestSuite = { node, body: [], tests: [], nested: active_suites.length > 0 };
		suites.push(suite);
		active_suites.push(suite);
		this.with_callback(node, (callback) => {
			if (callback.body !== undefined) {
				if (this._loop_statements.is_block(callback.body)) {
					suite.body.push(callback.body);
				}
				this._traversal.for_each_child(callback.body, (child) =>
					this.visit_suite_nodes(child, active_suites, suites, 0),
				);
			}
		});
		active_suites.pop();
	}

	/** Responsibilities: _test callback traversal_. **/
	private visit_test_call(node: ts.CallExpression, traversal: JestTestCallbackTraversal): void {
		if (traversal.callback_depth === 0) {
			const suite = traversal.active_suites.at(-1);
			if (suite !== undefined) {
				suite.tests.push(node);
			}
		}
		this._traversal.for_each_child(node, (child) =>
			this.visit_suite_nodes(child, traversal.active_suites, traversal.suites, traversal.callback_depth + 1),
		);
	}

	/** Responsibilities: _test suite membership scan_. **/
	private root_test_nodes(node: ts.Node, inside_suite: boolean, root_tests: ts.CallExpression[]): void {
		if (this._expression_shape.is_call_expression(node)) {
			const call_name = this._call_names.call_name(node.expression, node);
			if (call_name === this._describe_name) {
				this.with_callback(node, (callback) => {
					if (callback.body !== undefined) {
						this._traversal.for_each_child(callback.body, (child) =>
							this.root_test_nodes(child, true, root_tests),
						);
					}
				});
				return;
			}
			if (this._call_names.test_call(node, call_name) && !inside_suite) {
				root_tests.push(node);
			}
		}
		this._traversal.for_each_child(node, (child) => this.root_test_nodes(child, inside_suite, root_tests));
	}

	/** Responsibilities: _suite and test discovery_. **/
	private visit_suite_nodes(
		node: ts.Node,
		active_suites: JestSuite[],
		suites: JestSuite[],
		test_callback_depth: number,
	): void {
		if (this._expression_shape.is_call_expression(node)) {
			const call_name = this._call_names.call_name(node.expression, node);
			if (call_name === this._describe_name) {
				this.register_suite(node, active_suites, suites);
				return;
			}
			if (this._call_names.test_call(node, call_name)) {
				this.visit_test_call(node, { active_suites, suites, callback_depth: test_callback_depth });
				return;
			}
		}
		this._traversal.for_each_child(node, (child) =>
			this.visit_suite_nodes(child, active_suites, suites, test_callback_depth),
		);
	}

	/** Responsibilities: _Jest callback execution_. **/
	/** Responsibilities: _field initialization_. **/
	public constructor(
		describe_aliases: TypeScriptExpressionAliasesContract,
		test_aliases: TypeScriptExpressionAliasesContract,
		it_aliases: TypeScriptExpressionAliasesContract,
		static_expression_values: StaticExpressionValuesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._describe_name = JEST_DESCRIBE_NAME;
		this._call_names = new JestSuiteCallNames(
			describe_aliases,
			test_aliases,
			it_aliases,
			static_expression_values,
			ast_adapters,
		);
		this._callables = ast_adapters.declarations.callables;
		this._expression_shape = ast_adapters.expressions.shape;
		this._loop_statements = ast_adapters.statements.loops;
		this._traversal = ast_adapters.compiler.traversal;
	}

	/** Responsibilities: _public operation_. **/
	public with_callback(callback_call: ts.CallExpression, consumer: CallableConsumer): void {
		const candidate = callback_call.arguments.at(-1);
		if (candidate === undefined) {
			return;
		}
		const is_arrow = this._callables.is_arrow_function(candidate);
		const is_function = this._callables.is_function_expression(candidate);
		if (is_arrow || is_function) {
			consumer(candidate);
		}
	}

	/** Responsibilities: _collection top-level Jest suites_. **/
	public suites(source_file: ts.SourceFile): JestSuite[] {
		const suites: JestSuite[] = [];
		const active_suites: JestSuite[] = [];
		this._traversal.for_each_child(source_file, (child) =>
			this.visit_suite_nodes(child, active_suites, suites, 0),
		);
		return suites;
	}

	/** Responsibilities: _test case suite membership_. **/
	public tests_without_suite(source_file: ts.SourceFile): ts.CallExpression[] {
		const root_tests: ts.CallExpression[] = [];
		this._traversal.for_each_child(source_file, (child) => this.root_test_nodes(child, false, root_tests));
		return root_tests;
	}
}
