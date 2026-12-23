import {
	PROMISE_GLOBAL_IDENTIFIER,
	PROMISE_RESOLVE_METHOD,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/constants";
import type {
	CallableGlobalProcessExpressionAnalysis,
	GlobalProcessBinaryRequest,
	GlobalProcessExpressionRequest,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/type_script_global_process_argument_analysis_types";
import type {
	GlobalProcessIdentityLookup,
	GlobalProcessValueLookup,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/type_script_global_process_argument_analysis_types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _global process binary choices_, _process call argument resolution_. **/
export class GlobalProcessBinaryAnalysis {
	private readonly _values: GlobalProcessValueLookup;
	private readonly _identity_arguments: GlobalProcessIdentityLookup;
	private readonly _analyze_expression: CallableGlobalProcessExpressionAnalysis;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _logical conjunction process analysis_. **/
	private resolve_and(and_request: GlobalProcessBinaryRequest): boolean {
		const left_expression = and_request.expression.left;
		const right_request = { ...and_request, expression: and_request.expression.right };
		const left_contains_process = this._analyze_expression({ ...and_request, expression: left_expression });
		if (left_contains_process) {
			return this._analyze_expression(right_request);
		}
		const left_truthy_possible = !this._values.known_empty_value(left_expression, and_request.location, false);
		if (!left_truthy_possible) {
			return false;
		}
		return this._analyze_expression(right_request);
	}

	/** Responsibilities: _empty-value process alternative_. **/
	private empty_value_choice(binary_choice: GlobalProcessBinaryRequest, nullish: boolean): boolean {
		if (this._analyze_expression({ ...binary_choice, expression: binary_choice.expression.left })) {
			return true;
		}
		if (!this._values.known_empty_value(binary_choice.expression.left, binary_choice.location, nullish)) {
			return false;
		}
		return this._analyze_expression({ ...binary_choice, expression: binary_choice.expression.right });
	}

	/** Responsibilities: _Promise resolution lookup_. **/
	private promise_resolve_call(call: ts.CallExpression): boolean {
		return this._typescript.expression_shape.property_access_expression(call.expression).visit(
			(property_access) => {
				if (call.arguments.length !== 1) {
					return false;
				}
				return this._typescript.syntax.identifier(property_access.expression).visit(
					(promise_receiver) =>
						promise_receiver.text === PROMISE_GLOBAL_IDENTIFIER && property_access.name.text === PROMISE_RESOLVE_METHOD,
					() => false,
				);
			},
			() => false,
		);
	}

	/** Responsibilities: _binary process analysis setup_. **/
	public constructor(
		values: GlobalProcessValueLookup,
		identity_arguments: GlobalProcessIdentityLookup,
		analyze_expression: CallableGlobalProcessExpressionAnalysis,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._values = values;
		this._identity_arguments = identity_arguments;
		this._analyze_expression = analyze_expression;
		this._typescript = typescript;
	}

	/** Responsibilities: _conditional process value analysis_. **/
	public resolve_binary(binary_request: GlobalProcessBinaryRequest): boolean {
		const operator = binary_request.expression.operatorToken.kind;
		if (operator === ts.SyntaxKind.QuestionQuestionToken) {
			return this.empty_value_choice(binary_request, true);
		}
		if (operator === ts.SyntaxKind.BarBarToken) {
			return this.empty_value_choice(binary_request, false);
		}
		if (operator === ts.SyntaxKind.AmpersandAmpersandToken) {
			return this.resolve_and(binary_request);
		}
		return false;
	}

	/** Responsibilities: _process helper call lookup_. **/
	public resolve_call(call_expression: ts.CallExpression, call_request: GlobalProcessExpressionRequest): boolean {
		if (this.promise_resolve_call(call_expression)) {
			const resolved_promise_value = call_expression.arguments.at(0);
			if (resolved_promise_value === undefined) {
				return false;
			}
			return this._analyze_expression({ ...call_request, expression: resolved_promise_value });
		}
		const identity_argument = this._identity_arguments.identity_argument(call_expression, call_request.location);
		return identity_argument.visit(
			() => false,
			(argument) => this._analyze_expression({ ...call_request, expression: argument }),
		);
	}
}
