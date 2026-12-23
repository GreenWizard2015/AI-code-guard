import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _dynamic member name resolution_, _dynamic member owner extraction_. **/
export class DynamicRuntimeMemberExpressions {
	private readonly _static_expression_values: StaticExpressionValuesContract;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _runtime member name_. **/
	/** Responsibilities: _field initialization_. **/
	public constructor(
		static_expression_values: StaticExpressionValuesContract,
		expression_shape: TypeScriptAstExpressionShapeAdapterProtocol,
	) {
		this._static_expression_values = static_expression_values;
		this._expression_shape = expression_shape;
	}
	/** Responsibilities: _static element owner_. **/
	public static_element_owner(element_access: ts.ElementAccessExpression): boolean {
		const argument = element_access.argumentExpression;
		if (argument === undefined) {
			return false;
		}
		return this._static_expression_values.value(argument, element_access).length > 0;
	}
	/** Responsibilities: _public operation_. **/
	public member_name(member_expression: ts.Expression): string {
		if (this._expression_shape.is_identifier(member_expression)) {
			return member_expression.text;
		}
		if (!this._expression_shape.is_property_access(member_expression)) {
			return "";
		}
		if (!this._expression_shape.is_identifier(member_expression.expression)) {
			return "";
		}
		return member_expression.name.text;
	}
}
