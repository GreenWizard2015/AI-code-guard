import { METRIC_KIND_FUNCTION } from "src/constants";
import type { JestTestShapeAstAdapters } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/test-shape/types";
import type { JestTestShapeRuleContract } from "src/testing_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptAstControlStatementAdapterProtocol,
	TypeScriptAstLoopStatementAdapterProtocol,
} from "src/type_script_ast_statement_adapter_protocols";
import type { JestCallbackKind } from "src/types";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _callback type validation_, _assertion presence detection_. **/
export class JestTestShapeRule implements JestTestShapeRuleContract {
	private readonly _expect_aliases: TypeScriptExpressionAliasesContract;
	private readonly _source_file: ts.SourceFile;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	private readonly _control_statements: TypeScriptAstControlStatementAdapterProtocol;
	private readonly _loop_statements: TypeScriptAstLoopStatementAdapterProtocol;

	/** Responsibilities: _one expression wrapper removal_. **/
	private unwrap_once(wrapped_expression: ts.Expression): ts.Expression {
		if (this._expression_wrappers.is_parenthesized_expression(wrapped_expression)) {
			return wrapped_expression.expression;
		}
		if (this._expression_wrappers.is_non_null(wrapped_expression)) {
			return wrapped_expression.expression;
		}
		if (this._expression_wrappers.is_as_expression(wrapped_expression)) {
			return wrapped_expression.expression;
		}
		if (this._expression_wrappers.is_type_assertion(wrapped_expression)) {
			return wrapped_expression.expression;
		}
		if (this._expression_wrappers.is_satisfies_expression(wrapped_expression)) {
			return wrapped_expression.expression;
		}
		return wrapped_expression;
	}

	/** Responsibilities: _nested expression wrapper removal_. **/
	private unwrap_expression(input_expression: ts.Expression): ts.Expression {
		let current = input_expression;
		while (true) {
			const child = this.unwrap_once(current);
			if (child === current) {
				return current;
			}
			current = child;
		}
	}

	/** Responsibilities: _classification expression directly invokes_. **/
	private expect_expression(candidate_expression: ts.Expression, node: ts.Node): boolean {
		const current = this.unwrap_expression(candidate_expression);
		if (this._expression_wrappers.is_await_expression(current)) {
			return this.expect_expression(current.expression, node);
		}
		if (this._expression_shape.is_call_expression(current)) {
			const callee = this.unwrap_expression(current.expression);
			if (this._expression_shape.is_identifier(callee)) {
				if (this._expect_aliases.receiver({ expression: callee, node: current })) {
					return true;
				}
			}
			return this.expect_expression(current.expression, node);
		}
		if (this._expression_shape.is_property_access(current)) {
			return this.expect_expression(current.expression, node);
		}
		return false;
	}

	/** Responsibilities: _detection direct expect invocation_. **/
	private contains_direct_expect(callback: ts.FunctionLikeDeclaration): boolean {
		const body = callback.body;
		if (body === undefined) {
			return false;
		}
		if (!this._loop_statements.is_block(body)) {
			return false;
		}
		return body.statements.some(
			(statement) =>
				this._control_statements.is_expression_statement(statement) &&
				this.expect_expression(statement.expression, statement.expression),
		);
	}

	/** Responsibilities: _Jest invocation position conversion_. **/
	private line(node: ts.CallExpression): number {
		const position = node.getStart(this._source_file);
		const character = this._source_file.getLineAndCharacterOfPosition(position);
		return character.line + 1;
	}

	/** Responsibilities: _classification callback shape passed_. **/
	private callback_kind(node: ts.CallExpression): JestCallbackKind {
		const candidate = node.arguments[1];
		if (candidate !== undefined) {
			if (this._callables.is_arrow_function(candidate)) {
				return "arrow";
			}
			if (this._callables.is_function_expression(candidate)) {
				return METRIC_KIND_FUNCTION;
			}
		}
		return "other";
	}

	/** Responsibilities: _Jest test-shape state_. **/
	public constructor(
		source_file: ts.SourceFile,
		expect_aliases: TypeScriptExpressionAliasesContract,
		ast_adapters: JestTestShapeAstAdapters,
	) {
		this._source_file = source_file;
		this._expect_aliases = expect_aliases;
		this._callables = ast_adapters.declarations.callables;
		this._expression_shape = ast_adapters.expressions.shape;
		this._expression_wrappers = ast_adapters.expressions.wrappers;
		this._control_statements = ast_adapters.statements.control;
		this._loop_statements = ast_adapters.statements.loops;
	}
	/** Responsibilities: _public operation_. **/
	public non_arrow_lines(tests: ts.CallExpression[]): number[] {
		const lines: number[] = [];
		for (const test of tests) {
			if (this.callback_kind(test) !== "arrow") {
				lines.push(this.line(test));
			}
		}
		return lines;
	}

	/** Responsibilities: _collection lines Jest tests_. **/
	public missing_expect_lines(tests: ts.CallExpression[]): number[] {
		const lines: number[] = [];
		for (const test of tests) {
			const callback = test.arguments[1];
			if (callback === undefined || !this._callables.is_arrow_function(callback)) {
				continue;
			}
			if (!this.contains_direct_expect(callback)) {
				lines.push(this.line(test));
			}
		}
		return lines;
	}
}
