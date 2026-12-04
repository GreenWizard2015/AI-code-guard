import { JEST_DESCRIBE_NAME } from "src/constants";
import type { JestSuite } from "src/model/ast/normalized_ast_types";
import { JestSuiteCallNames } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_suite_call_names";
import type { CallableConsumer } from "src/runtime_types";
import type { JestSuiteCollectorContract, JestTestCallbackTraversal } from "src/testing_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _Jest suite discovery_, _Jest suite alias resolution_. **/
export class JestSuiteCollector implements JestSuiteCollectorContract {
	private readonly _describe_name: string;
	private readonly _call_names: JestSuiteCallNames;

	/** Responsibilities: _suite callback traversal_. **/
	private register_suite(node: ts.CallExpression, active_suites: JestSuite[], suites: JestSuite[]): void {
		const suite: JestSuite = { node, body: [], tests: [], nested: active_suites.length > 0 };
		suites.push(suite);
		active_suites.push(suite);
		this.with_callback(node, (callback) => {
			if (callback.body !== undefined) {
				if (ts.isBlock(callback.body)) {
					suite.body.push(callback.body);
				}
				ts.forEachChild(callback.body, (child) => this.visit_suite_nodes(child, active_suites, suites, 0));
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
		ts.forEachChild(node, (child) =>
			this.visit_suite_nodes(child, traversal.active_suites, traversal.suites, traversal.callback_depth + 1),
		);
	}

	/** Responsibilities: _test suite membership scan_. **/
	private root_test_nodes(node: ts.Node, inside_suite: boolean, root_tests: ts.CallExpression[]): void {
		if (ts.isCallExpression(node)) {
			const call_name = this._call_names.call_name(node.expression, node);
			if (call_name === this._describe_name) {
				this.with_callback(node, (callback) => {
					if (callback.body !== undefined) {
						ts.forEachChild(callback.body, (child) => this.root_test_nodes(child, true, root_tests));
					}
				});
				return;
			}
			if (this._call_names.test_call(node, call_name) && !inside_suite) {
				root_tests.push(node);
			}
		}
		ts.forEachChild(node, (child) => this.root_test_nodes(child, inside_suite, root_tests));
	}

	/** Responsibilities: _suite and test discovery_. **/
	private visit_suite_nodes(
		node: ts.Node,
		active_suites: JestSuite[],
		suites: JestSuite[],
		test_callback_depth: number,
	): void {
		if (ts.isCallExpression(node)) {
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
		ts.forEachChild(node, (child) => this.visit_suite_nodes(child, active_suites, suites, test_callback_depth));
	}

	/** Responsibilities: _Jest callback execution_. **/
	/** Responsibilities: _field initialization_. **/
	public constructor(
		describe_aliases: TypeScriptExpressionAliasesContract,
		test_aliases: TypeScriptExpressionAliasesContract,
		it_aliases: TypeScriptExpressionAliasesContract,
	) {
		this._describe_name = JEST_DESCRIBE_NAME;
		this._call_names = new JestSuiteCallNames(describe_aliases, test_aliases, it_aliases);
	}

	/** Responsibilities: _public operation_. **/
	public with_callback(callback_call: ts.CallExpression, consumer: CallableConsumer): void {
		const candidate = callback_call.arguments.at(-1);
		if (candidate === undefined) {
			return;
		}
		if (ts.isArrowFunction(candidate) || ts.isFunctionExpression(candidate)) {
			consumer(candidate);
		}
	}

	/** Responsibilities: _collection top-level Jest suites_. **/
	public suites(source_file: ts.SourceFile): JestSuite[] {
		const suites: JestSuite[] = [];
		const active_suites: JestSuite[] = [];
		ts.forEachChild(source_file, (child) => this.visit_suite_nodes(child, active_suites, suites, 0));
		return suites;
	}

	/** Responsibilities: _test case suite membership_. **/
	public tests_without_suite(source_file: ts.SourceFile): ts.CallExpression[] {
		const root_tests: ts.CallExpression[] = [];
		ts.forEachChild(source_file, (child) => this.root_test_nodes(child, false, root_tests));
		return root_tests;
	}
}
