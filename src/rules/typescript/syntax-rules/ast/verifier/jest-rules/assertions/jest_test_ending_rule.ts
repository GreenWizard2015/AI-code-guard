import type { JestTestCaseCounterContract } from "src/testing_protocols";
import type { JestAssertionAstAdapterDependencies } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/assertions/types";
import type { TypeScriptAstDeclarationAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstStatementAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _direct assertion recognition_, _callback ending validation_. **/
export class JestTestEndingRule implements JestTestCaseCounterContract {
	private readonly _expect_aliases: TypeScriptExpressionAliasesContract;
	private readonly _declarations: TypeScriptAstDeclarationAdapterDependencies;
	private readonly _expressions: TypeScriptAstExpressionAdapterDependencies;
	private readonly _statements: TypeScriptAstStatementAdapterDependencies;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;

	/** Responsibilities: _classification expression directly invokes_. **/
	private expect_expression(expression: ts.Expression, node: ts.Node): boolean {
		const current = this._expect_aliases.unwrapped(expression);
		if (this._expressions.wrappers.is_await_expression(current)) {
			return this.expect_expression(current.expression, node);
		}
		if (this._expressions.shape.is_call_expression(current)) {
			const callee = this._expect_aliases.unwrapped(current.expression);
			if (this._expressions.shape.is_identifier(callee)) {
				if (this._expect_aliases.receiver({ expression: callee, node: node })) {
					return true;
				}
			}
			return this.expect_expression(callee, node);
		}
		if (this._expressions.shape.is_property_access(current)) {
			return this.expect_expression(current.expression, node);
		}
		return false;
	}

	/** Responsibilities: _collection expect invocation test_. **/
	private expect_calls(callback: ts.FunctionLikeDeclaration): ts.CallExpression[] {
		const calls: ts.CallExpression[] = [];
		const body = callback.body;
		if (body === undefined || !this._statements.loops.is_block(body)) {
			return calls;
		}
		const visit = (node: ts.Node): void => {
			if (this._expressions.shape.is_call_expression(node)) {
				const callee = this._expect_aliases.unwrapped(node.expression);
				if (this._expressions.shape.is_identifier(callee)) {
					if (this._expect_aliases.receiver({ expression: callee, node: node })) {
						calls.push(node);
					}
				}
			}
			this._traversal.for_each_child(node, visit);
		};
		visit(body);
		return calls;
	}

	/** Responsibilities: _classification expect invocation direct_. **/
	private is_direct_expect(call: ts.CallExpression, body: ts.Block): boolean {
		let current: ts.Node = call;
		while (current.parent !== undefined && current.parent !== body) {
			current = current.parent;
		}
		if (!this._statements.control.is_expression_statement(current)) {
			return false;
		}
		return this.expect_expression(current.expression, current);
	}

	/** Responsibilities: _callback final assertion_. **/
	private assertion_tail(statements: ts.NodeArray<ts.Statement>): boolean {
		const final_statement = statements.at(-1);
		if (final_statement === undefined) {
			return false;
		}
		if (!this._statements.control.is_expression_statement(final_statement)) {
			return false;
		}
		return this.expect_expression(final_statement.expression, final_statement);
	}

	/** Responsibilities: _classification test body ends_. **/
	private has_valid_ending(callback: ts.FunctionLikeDeclaration): boolean {
		const body = callback.body;
		if (body === undefined || !this._statements.loops.is_block(body)) {
			return true;
		}
		if (this.expect_calls(callback).some((call) => !this.is_direct_expect(call, body))) {
			return false;
		}
		return this.assertion_tail(body.statements);
	}

	/** Responsibilities: _classification Jest invocation usage_. **/
	private has_invalid_callback(node: ts.CallExpression): boolean {
		const candidate = node.arguments[1];
		if (candidate === undefined) {
			return false;
		}
		if (!this._declarations.callables.is_arrow_function(candidate)) {
			if (!this._declarations.callables.is_function_expression(candidate)) {
				return false;
			}
		}
		return !this.has_valid_ending(candidate);
	}

	/** Responsibilities: _test case count_. **/
	private test_case_count(test: ts.CallExpression): number {
		const invocation = this._expect_aliases.unwrapped(test.expression);
		if (!this._expressions.shape.is_call_expression(invocation)) {
			return 1;
		}
		const factory = this._expect_aliases.unwrapped(invocation.expression);
		if (!this._expressions.shape.is_property_access(factory)) {
			return 1;
		}
		if (factory.name.text !== "each") {
			return 1;
		}
		const cases = invocation.arguments.at(0);
		if (cases !== undefined && this._expressions.shape.is_array_literal(cases)) {
			return cases.elements.length;
		}
		return 1;
	}

	/** Responsibilities: _collection lines Jest tests_. **/
	/** Responsibilities: _field initialization_. **/
	public constructor(
		expect_aliases: TypeScriptExpressionAliasesContract,
		adapters: JestAssertionAstAdapterDependencies,
	) {
		this._expect_aliases = expect_aliases;
		this._declarations = adapters.declarations;
		this._expressions = adapters.expressions;
		this._statements = adapters.statements;
		this._traversal = adapters.traversal;
	}
	/** Responsibilities: _public operation_. **/
	public invalid_test_lines(source_file: ts.SourceFile, tests: ts.CallExpression[]): number[] {
		const lines: number[] = [];
		for (const test of tests) {
			if (this.has_invalid_callback(test)) {
				lines.push(source_file.getLineAndCharacterOfPosition(test.getStart(source_file)).line + 1);
			}
		}
		return lines;
	}

	/** Responsibilities: _test case count_. **/
	public test_count(tests: ts.CallExpression[]): number {
		return tests.reduce((count, test) => count + this.test_case_count(test), 0);
	}
}
