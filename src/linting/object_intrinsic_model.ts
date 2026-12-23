import {
	TYPESCRIPT_OBJECT_OWN_PROPERTY_METHOD,
	TYPESCRIPT_OBJECT_STRING_METHOD,
	TYPESCRIPT_PROTOTYPE_NAME,
} from "src/constants";
import { ObjectIntrinsicMemberModel } from "src/linting/object_intrinsic_member_model";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { ObjectValueRulesContract } from "src/runtime_protocols";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import { TypeScriptMemberAliases } from "src/type_script_member_aliases";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type { TypeScriptMemberAliasesContract } from "src/typescript_runtime_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _Object intrinsic member model_, _Object string operation model_. **/
export class ObjectIntrinsicModel implements ObjectValueRulesContract {
	private readonly _object_aliases: TypeScriptExpressionAliasesContract;
	private readonly _static_expression_values: StaticExpressionValuesContract;
	private readonly _object_member_aliases: TypeScriptMemberAliasesContract;
	private readonly _member_model: ObjectIntrinsicMemberModel;
	private readonly _object_method_name: string;
	private readonly _string_conversion_name: string;
	private readonly _prototype_member_aliases: TypeScriptMemberAliasesContract;
	private readonly _expression_shapes: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _forwarded Object.assign identity_. **/
	private forwarded_object_assign(forwarded_member: ts.Expression, forwarded_source_call: ts.CallExpression): boolean {
		if (!this._expression_shapes.is_property_access(forwarded_member)) {
			return false;
		}
		if (forwarded_member.name.text !== "call" && forwarded_member.name.text !== "apply") {
			return false;
		}
		if (!this._expression_shapes.is_identifier(forwarded_member.expression)) {
			return false;
		}
		return this._object_member_aliases.property({
			expression: forwarded_member.expression,
			node: forwarded_source_call,
			name: "assign",
		});
	}

	/** Responsibilities: _forwarded Object method identity_. **/
	private forwarded_method_target(expression: ts.Expression, method_candidate: ts.CallExpression): boolean {
		const property_access = this._expression_shapes.is_property_access(expression);
		const element_access = this._expression_shapes.is_element_access(expression);
		if (!property_access && !element_access) {
			return false;
		}
		const member_name = this._member_model.member_name(expression, method_candidate);
		if (member_name !== "call" && member_name !== "apply") {
			return false;
		}
		return this._member_model.object_chain(expression.expression, method_candidate);
	}

	/** Responsibilities: _Object method target identity_. **/
	private object_method_target(expression: ts.Expression, method_candidate: ts.CallExpression): boolean {
		if (this._expression_shapes.is_identifier(expression)) {
			return this._object_member_aliases.property({
				expression,
				node: method_candidate,
				name: this._object_method_name,
			});
		}
		return this.forwarded_method_target(expression, method_candidate);
	}

	/** Responsibilities: _Object intrinsic model initialization_. **/
	public constructor(
		static_expression_values: StaticExpressionValuesContract,
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_names: ExpressionNamesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._static_expression_values = static_expression_values;
		this._expression_shapes = ast_adapters.expressions.shape;
		this._object_method_name = TYPESCRIPT_OBJECT_OWN_PROPERTY_METHOD;
		this._string_conversion_name = TYPESCRIPT_OBJECT_STRING_METHOD;
		this._object_aliases = new TypeScriptExpressionAliases(
			"Object",
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		this._object_member_aliases = new TypeScriptMemberAliases(
			"Object",
			(expression, node) => this._static_expression_values.value(expression, node),
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		const prototype_path = `Object.${TYPESCRIPT_PROTOTYPE_NAME}`;
		this._prototype_member_aliases = new TypeScriptMemberAliases(
			prototype_path,
			(expression, node) => this._static_expression_values.value(expression, node),
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		this._member_model = new ObjectIntrinsicMemberModel(
			this._object_aliases,
			this._static_expression_values,
			declaration_index,
			expression_names,
			ast_adapters,
		);
	}

	/** Responsibilities: _Object string operation classification_. **/
	public object_string(string_candidate: ts.Node): boolean {
		if (!this._expression_shapes.is_call_expression(string_candidate)) {
			return false;
		}
		const access = string_candidate.expression;
		const property_access = this._expression_shapes.is_property_access(access);
		const element_access = this._expression_shapes.is_element_access(access);
		if (!property_access && !element_access) {
			return false;
		}
		const expression = this._object_aliases.unwrapped(access.expression);
		if (this._expression_shapes.is_identifier(expression)) {
			return this._prototype_member_aliases.property({
				expression,
				node: string_candidate,
				name: this._string_conversion_name,
			});
		}
		return this._member_model.prototype_string_member(expression, string_candidate, this._string_conversion_name);
	}

	/** Responsibilities: _Object.assign operation classification_. **/
	public object_assign(assign_candidate: ts.Node): boolean {
		if (!this._expression_shapes.is_call_expression(assign_candidate)) {
			return false;
		}
		if (this._expression_shapes.is_identifier(assign_candidate.expression)) {
			return this._object_member_aliases.property({
				expression: assign_candidate.expression,
				node: assign_candidate,
				name: "assign",
			});
		}
		const expression = this._object_aliases.unwrapped(assign_candidate.expression);
		if (this.forwarded_object_assign(expression, assign_candidate)) {
			return true;
		}
		if (this._expression_shapes.is_identifier(expression)) {
			return this._object_member_aliases.property({ expression, node: assign_candidate, name: "assign" });
		}
		return this._member_model.object_member(expression, assign_candidate, "assign");
	}

	/** Responsibilities: _Object method operation classification_. **/
	public object_method(method_candidate: ts.Node): boolean {
		if (!this._expression_shapes.is_call_expression(method_candidate)) {
			return false;
		}
		const expression = this._object_aliases.unwrapped(method_candidate.expression);
		return this.object_method_target(expression, method_candidate);
	}

	/** Responsibilities: _Object own-property operation classification_. **/
	public object_has_own(candidate: ts.Node): boolean {
		if (!this._expression_shapes.is_call_expression(candidate)) {
			return false;
		}
		return this._member_model.object_member(candidate.expression, candidate, "hasOwn");
	}
}
