import {
	GLOBAL_THIS_IDENTIFIER,
	PROCESS_GLOBAL_IDENTIFIER,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/constants";
import { GlobalProcessBinaryAnalysis } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/global_process_binary_analysis";
import { GlobalProcessLiteralAnalysis } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/global_process_literal_analysis";
import type {
	GlobalProcessArgumentHostContract,
	GlobalProcessExpressionRequest,
	GlobalProcessIdentityLookup,
	GlobalProcessShadowLookup,
	GlobalProcessValueLookup,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/type_script_global_process_argument_analysis_types";
import type {
	GlobalProcessArgumentAnalysisContract,
	GlobalProcessArgumentQuery,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_usage_types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _global process argument analysis_, _process expression traversal_, _process alias lookup_. **/
export class GlobalProcessArgumentAnalysis implements GlobalProcessArgumentAnalysisContract {
	private readonly _host: GlobalProcessArgumentHostContract;
	private readonly _values: GlobalProcessValueLookup;
	private readonly _shadowing: GlobalProcessShadowLookup;
	private readonly _literal_analysis: GlobalProcessLiteralAnalysis;
	private readonly _binary_analysis: GlobalProcessBinaryAnalysis;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _transparent expression unwrapping_. **/
	private unwrap_expression(expression: ts.Expression): ts.Expression {
		return this._typescript.expression_shape.parenthesized_expression(expression).visit(
			(parenthesized) => this.unwrap_expression(parenthesized.expression),
			() =>
				this._typescript.expression_construction.as_expression(expression).visit(
					(as_expression) => this.unwrap_expression(as_expression.expression),
					() =>
						this._typescript.expression_construction.satisfies_expression(expression).visit(
							(satisfies_expression) => this.unwrap_expression(satisfies_expression.expression),
							() =>
								this._typescript.expression_shape.non_null_expression(expression).visit(
									(non_null) => this.unwrap_expression(non_null.expression),
									() =>
										this._typescript.syntax.await_expression(expression).visit(
											(await_expression) => this.unwrap_expression(await_expression.expression),
											() => expression,
										),
								),
						),
				),
		);
	}

	/** Responsibilities: _process global reference classification_. **/
	private process_global_reference(identifier: ts.Identifier, request: GlobalProcessExpressionRequest): boolean {
		if (identifier.text !== PROCESS_GLOBAL_IDENTIFIER) {
			return false;
		}
		return !this._shadowing.identifier_shadowed(identifier, request.location);
	}

	/** Responsibilities: _process alias tracing_. **/
	private resolve_identifier(identifier: ts.Identifier, identifier_request: GlobalProcessExpressionRequest): boolean {
		if (this.process_global_reference(identifier, identifier_request)) {
			return true;
		}
		if (identifier.text === PROCESS_GLOBAL_IDENTIFIER) {
			return false;
		}
		if (identifier_request.visited.has(identifier.text)) {
			return false;
		}
		const initializer = this._host.variable_initializer(identifier.text, identifier_request.location, new Set());
		return initializer.visit(
			() => false,
			(value) => {
				const visited = new Set(identifier_request.visited);
				visited.add(identifier.text);
				return this.analyze_expression({ ...identifier_request, expression: value, visited });
			},
		);
	}

	/** Responsibilities: _property path process lookup_. **/
	private resolve_property_access(
		property_access: ts.PropertyAccessExpression,
		property_request: GlobalProcessExpressionRequest,
	): boolean {
		if (property_access.name.text === PROCESS_GLOBAL_IDENTIFIER) {
			const receiver = property_access.expression;
			const is_global_this = this._typescript.syntax.identifier(receiver).visit(
				(identifier) => identifier.text === GLOBAL_THIS_IDENTIFIER,
				() => false,
			);
			if (is_global_this) {
				return true;
			}
		}
		const value = this._host.object_property(
			property_access.expression,
			property_access.name.text,
			property_request.location,
			property_request.visited,
		);
		return value.visit(
			() => false,
			(resolved) => this.analyze_expression({ ...property_request, expression: resolved }),
		);
	}

	/** Responsibilities: _computed property process lookup_. **/
	private resolve_element_access(
		expression: ts.ElementAccessExpression,
		argument_expression: ts.Expression,
		element_request: GlobalProcessExpressionRequest,
	): boolean {
		const key = this._values.property_key(argument_expression, element_request.location);
		return key.visit(
			() => false,
			(property_key) => {
				const value = this._host.object_property(
					expression.expression,
					property_key,
					element_request.location,
					element_request.visited,
				);
				return value.visit(
					() => false,
					(resolved) => this.analyze_expression({ ...element_request, expression: resolved }),
				);
			},
		);
	}

	/** Responsibilities: _process expression dispatch_. **/
	private resolve_expression_reference(reference_request: GlobalProcessExpressionRequest): boolean {
		const expression = reference_request.expression;
		return this._typescript.syntax.identifier(expression).visit(
			(identifier) => this.resolve_identifier(identifier, reference_request),
			() =>
				this._typescript.expression_shape.property_access_expression(expression).visit(
					(property_access) => this.resolve_property_access(property_access, reference_request),
					() =>
						this._typescript.expression_construction.element_access_expression(expression).visit(
							(element_access) => {
								const argument = element_access.argumentExpression;
								if (argument === undefined) {
									return false;
								}
								return this.resolve_element_access(element_access, argument, reference_request);
							},
							() => this._literal_analysis.resolve(reference_request),
						),
				),
		);
	}

	/** Responsibilities: _process expression dispatch_. **/
	private analyze_expression(expression_request: GlobalProcessExpressionRequest): boolean {
		const expression = this.unwrap_expression(expression_request.expression);
		const request = { ...expression_request, expression };
		return this._typescript.expression_construction.binary_expression(expression).visit(
			(binary_expression) => this._binary_analysis.resolve_binary({ ...request, expression: binary_expression }),
			() =>
				this._typescript.expression_construction.call_expression(expression).visit(
					(call_expression) => this._binary_analysis.resolve_call(call_expression, request),
					() => this.resolve_expression_reference(request),
				),
		);
	}

	/** Responsibilities: _global process analysis setup_. **/
	public constructor(
		host: GlobalProcessArgumentHostContract,
		values: GlobalProcessValueLookup,
		identity_arguments: GlobalProcessIdentityLookup,
		shadowing: GlobalProcessShadowLookup,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._host = host;
		this._values = values;
		this._shadowing = shadowing;
		this._typescript = typescript;
		this._literal_analysis = new GlobalProcessLiteralAnalysis(
			(request) => this.analyze_expression(request),
			typescript,
		);
		this._binary_analysis = new GlobalProcessBinaryAnalysis(
			values,
			identity_arguments,
			(request) => this.analyze_expression(request),
			typescript,
		);
	}

	/** Responsibilities: _global process argument classification_. **/
	public contains_process(query: GlobalProcessArgumentQuery): boolean {
		return this.analyze_expression({ ...query, visited: new Set() });
	}
}
