import type { ProxyArgumentCollection } from "src/rules/typescript/syntax-rules/callables/proxies/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptModuleExpressionConstructionAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _proxy argument matching_, _proxy parameter extraction_. **/
export class ProxyArgumentMapper {
	private readonly _callable_candidate: ts.Node;
	private readonly _proxy_invocation: ts.Node;
	private readonly _expressions: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_construction: TypeScriptModuleExpressionConstructionAdapterProtocol;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;

	/** Responsibilities: _proxy argument insertion_. **/
	private append_argument(argument: ts.Expression, argument_collection: ProxyArgumentCollection): boolean {
		if (!this._expressions.is_spread_element(argument)) {
			argument_collection.values.push(argument);
			return true;
		}
		if (!this._expressions.is_array_literal(argument.expression)) {
			return false;
		}
		argument_collection.values.push(...argument.expression.elements);
		return true;
	}

	/** Responsibilities: _proxy argument expansion_. **/
	private append_expanded_arguments(
		callable_invocation: ts.Node,
		expanded_collection: ProxyArgumentCollection,
	): boolean {
		return this._expression_construction.call_expression(callable_invocation).visit(
			(call_expression) =>
				call_expression.arguments.every((argument) => this.append_argument(argument, expanded_collection)),
			() =>
				this._expression_construction.new_expression(callable_invocation).visit(
					(new_expression) => {
						const provided_arguments = new_expression.arguments;
						if (provided_arguments === undefined) {
							return true;
						}
						return provided_arguments.every((argument) => this.append_argument(argument, expanded_collection));
					},
					() => false,
				),
		);
	}

	/** Responsibilities: _proxy argument name extraction_. **/
	private argument_names(arguments_list: readonly ts.Expression[]): string[] {
		const names: string[] = [];
		for (let argument of arguments_list) {
			while (this._expressions.is_property_access(argument)) {
				argument = argument.expression;
			}
			if (!this._expressions.is_identifier(argument)) {
				return [];
			}
			names.push(argument.text);
		}
		return names;
	}

	/** Responsibilities: _proxy initialization_. **/
	public constructor(
		callable_candidate: ts.Node,
		proxy_invocation: ts.Node,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._callable_candidate = callable_candidate;
		this._proxy_invocation = proxy_invocation;
		this._expressions = ast_adapters.expressions.shape;
		this._expression_construction = ast_adapters.typescript.expression_construction;
		this._callables = ast_adapters.declarations.callables;
	}

	/** Responsibilities: _proxy parameter names_. **/
	public parameter_names(): readonly string[] {
		const callable_candidate = this._callable_candidate;
		if (!this._callables.is_function_like(callable_candidate)) {
			return [];
		}
		const identifiers = callable_candidate.parameters
			.map((parameter) => parameter.name)
			.filter((parameter) => this._expressions.is_identifier(parameter));
		if (identifiers.length !== callable_candidate.parameters.length) {
			return [];
		}
		return identifiers.map((identifier) => identifier.text);
	}

	/** Responsibilities: _proxy argument-to-parameter matching_. **/
	public matching_arguments(parameters: readonly string[]): boolean {
		const argument_collection: ProxyArgumentCollection = { values: [] };
		if (!this.append_expanded_arguments(this._proxy_invocation, argument_collection)) {
			return false;
		}
		if (argument_collection.values.length !== parameters.length) {
			return false;
		}
		const names = this.argument_names(argument_collection.values);
		if (names.length !== parameters.length) {
			return false;
		}
		const sorted_parameters = parameters.slice();
		sorted_parameters.sort();
		names.sort();
		return names.every((name, index) => name === sorted_parameters[index]);
	}
}
