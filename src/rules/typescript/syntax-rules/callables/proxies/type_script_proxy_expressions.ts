import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptModuleExpressionConstructionAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import type { TypeScriptProxyExpressionsContract } from "src/typescript_analysis_protocols";
import type ts from "typescript";

/** Responsibilities: _property chain extraction_, _transparent expression unwrapping_. **/
export class TypeScriptProxyExpressions implements TypeScriptProxyExpressionsContract {
	private readonly _static_expression_values: StaticExpressionValuesContract;
	private readonly _expressions: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	private readonly _construction: TypeScriptModuleExpressionConstructionAdapterProtocol;

	/** Responsibilities: _transparent expression classification_. **/
	private is_transparent_expression(expression_candidate: ts.Node): boolean {
		if (this._wrappers.is_parenthesized_expression(expression_candidate)) {
			return true;
		}
		if (this._wrappers.is_non_null(expression_candidate)) {
			return true;
		}
		if (this._wrappers.is_as_expression(expression_candidate)) {
			return true;
		}
		if (this._wrappers.is_type_assertion(expression_candidate)) {
			return true;
		}
		return this._wrappers.is_satisfies_expression(expression_candidate);
	}

	/** Responsibilities: _transparent expression unwrapping_. **/
	private transparent_expression(transparent_expression_node: ts.Node): ts.Expression {
		if (this._wrappers.is_parenthesized_expression(transparent_expression_node)) {
			return transparent_expression_node.expression;
		}
		if (this._wrappers.is_non_null(transparent_expression_node)) {
			return transparent_expression_node.expression;
		}
		if (this._wrappers.is_as_expression(transparent_expression_node)) {
			return transparent_expression_node.expression;
		}
		if (this._wrappers.is_type_assertion(transparent_expression_node)) {
			return transparent_expression_node.expression;
		}
		if (this._wrappers.is_satisfies_expression(transparent_expression_node)) {
			return transparent_expression_node.expression;
		}
		throw new Error("Node is not a transparent expression.");
	}

	/** Responsibilities: _element property chain_. **/
	private element_property_chain(element_access: ts.ElementAccessExpression): string[] {
		const argument = element_access.argumentExpression;
		if (argument === undefined) {
			return [];
		}
		const property_name = this._static_expression_values.value(argument, element_access);
		if (property_name === "") {
			return [];
		}
		const chain = this.property_chain(element_access.expression);
		chain.push(property_name);
		return chain;
	}

	/** Responsibilities: _named property chain_. **/
	private named_property_chain(property_access: ts.PropertyAccessExpression): string[] {
		const chain = this.property_chain(property_access.expression);
		chain.push(property_access.name.text);
		return chain;
	}

	/** Responsibilities: _property chain collection_. **/
	/** Responsibilities: _field initialization_. **/
	public constructor(
		static_expression_values: StaticExpressionValuesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._static_expression_values = static_expression_values;
		this._expressions = ast_adapters.expressions.shape;
		this._wrappers = ast_adapters.expressions.wrappers;
		this._construction = ast_adapters.typescript.expression_construction;
	}
	/** Responsibilities: _public operation_. **/
	public property_chain(property_candidate: ts.Node): string[] {
		if (this.is_transparent_expression(property_candidate)) {
			return this.property_chain(this.transparent_expression(property_candidate));
		}
		if (this._expressions.is_identifier(property_candidate)) {
			return [property_candidate.text];
		}
		const element_chain = this._construction.element_access_expression(property_candidate).visit(
			(element_access) => this.element_property_chain(element_access),
			() => [],
		);
		if (element_chain.length > 0) {
			return element_chain;
		}
		if (this._expressions.is_property_access(property_candidate)) {
			return this.named_property_chain(property_candidate);
		}
		return [];
	}

	/** Responsibilities: _property chain membership_. **/
	public contains_property(property_owner: ts.Node, property: string): boolean {
		return this.property_chain(property_owner).includes(property);
	}
}
