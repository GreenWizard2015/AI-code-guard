import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { RuleContract } from "src/reporting_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import type { JestTestShapeAstAdapters } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/types";
import type { TypeScriptAstControlStatementAdapterProtocol, TypeScriptAstLoopStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import { JestAsyncResultObservation } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/async/jest_async_result_observation";
import { JestExecutionRegion } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/async/jest_execution_region";
import type {
	JestAsyncCompletionRulesContract,
	JestBindingIndexContract,
	JestSuiteCollectorContract,
} from "src/testing_protocols";
import type { JestAsyncCallbackContext } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/async/types";
import type ts from "typescript";

/** Responsibilities: _async callback diagnostics_, _completion violation reporting_. **/
export class JestAsyncCompletionRules implements JestAsyncCompletionRulesContract {
	private readonly _suite_collector: JestSuiteCollectorContract;
	private readonly _bindings: JestBindingIndexContract;
	private readonly _rule: RuleContract;
	private readonly _ast: JestTestShapeAstAdapters;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _statement_control: TypeScriptAstControlStatementAdapterProtocol;
	private readonly _statement_loops: TypeScriptAstLoopStatementAdapterProtocol;
	private readonly _declaration_members: TypeScriptAstMemberDeclarationAdapterProtocol;

	/** Responsibilities: _discarded async result detection_. **/
	private discarded_call(
		node: ts.Node,
		callback_context: JestAsyncCallbackContext,
	): boolean {
		if (!this._expression_shape.is_call_expression(node) || !callback_context.bindings.async_call(node)) {
			return false;
		}
		const parent = node.parent;
		if (this._statement_control.is_expression_statement(parent)) {
			return parent.expression === node;
		}
		if (
			!this._declaration_members.is_variable_declaration(parent) ||
			parent.initializer !== node
		) {
			return false;
		}
		return this.discarded_variable_result(parent, callback_context);
	}

	/** Responsibilities: _async variable result observation_. **/
	private discarded_variable_result(
		declaration: ts.VariableDeclaration,
		callback_context: JestAsyncCallbackContext,
	): boolean {
		const { callback, bindings } = callback_context;
		if (callback.body === undefined) {
			return false;
		}
		if (!this._statement_loops.is_block(callback.body)) {
			return false;
		}
		const observation = new JestAsyncResultObservation(
			declaration,
			callback.body,
			callback,
			bindings,
			this._ast,
		);
		return !observation.completed();
	}

	/** Responsibilities: _async callback diagnostics_. **/
	private append_callback(
		violations: ViolationContract[],
		file: string,
		source_file: ts.SourceFile,
		callback: ts.FunctionLikeDeclaration,
	): void {
		const callback_context: JestAsyncCallbackContext = { callback, bindings: this._bindings };
		if (callback.body === undefined) {
			return;
		}
		const region = new JestExecutionRegion(callback.body, (node) => {
			if (!this.discarded_call(node, callback_context)) {
				return;
			}
			const line = source_file.getLineAndCharacterOfPosition(node.getStart(source_file)).line + 1;
			violations.push(this._rule.violation(file, line));
		}, this._ast);
		region.visit();
	}

	/** Responsibilities: _async completion rule initialization_. **/
	public constructor(
		suite_collector: JestSuiteCollectorContract,
		bindings: JestBindingIndexContract,
		ast: JestTestShapeAstAdapters,
	) {
		this._suite_collector = suite_collector;
		this._bindings = bindings;
		this._rule = new DiagnosticRule("unasserted-async-completion");
		this._ast = ast;
		this._expression_shape = ast.expressions.shape;
		this._statement_control = ast.statements.control;
		this._statement_loops = ast.statements.loops;
		this._declaration_members = ast.declarations.members;
	}

	/** Responsibilities: _async completion diagnostics_. **/
	public append(
		violations: ViolationContract[],
		file: string,
		source_file: ts.SourceFile,
		tests: ts.CallExpression[],
	): void {
		for (const test of tests) {
			this._suite_collector.with_callback(test, (callback) => {
				this.append_callback(violations, file, source_file, callback);
			});
		}
	}
}
