import { TYPESCRIPT_PROTOTYPE_NAME } from "src/constants";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstExpressionWrapperAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { RuntimeBuiltinAliasAnalysisContract } from "src/rules/typescript/syntax-rules/runtime/builtins/types";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { TypeScriptProxyExpressionsContract } from "src/typescript_analysis_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type { TypeScriptBuiltinMutationContract } from "src/typescript_runtime_protocols";
import type { RuntimeBuiltinPredicatesOptions } from "src/rules/typescript/syntax-rules/runtime/builtins/types";
import { SyntaxKind } from "typescript";
import type ts from "typescript";

/** Responsibilities: _prototype mutation recognition_, _prototype alias analysis_. **/
export class RuntimeBuiltinPredicates implements TypeScriptBuiltinMutationContract {
	private readonly _assignment_kinds: Set<ts.SyntaxKind>;
	private readonly _object_aliases: TypeScriptExpressionAliasesContract;
	private readonly _reflect_aliases: TypeScriptExpressionAliasesContract;
	private readonly _static_expression_values: StaticExpressionValuesContract;
	private readonly _proxy_expressions: TypeScriptProxyExpressionsContract;
	private readonly _alias_analysis: RuntimeBuiltinAliasAnalysisContract;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;

	/** Responsibilities: _prototype member target_. **/
	private prototype_member_target(member_access: ts.Expression): boolean {
		if (!this.member_access(member_access)) {
			return false;
		}
		return this._proxy_expressions.contains_property(member_access, TYPESCRIPT_PROTOTYPE_NAME);
	}

	/** Responsibilities: _member access classification_. **/
	private member_access(candidate: ts.Expression): boolean {
		if (this._expression_shape.is_property_access(candidate)) {
			return true;
		}
		return this._expression_shape.is_element_access(candidate);
	}

	/** Responsibilities: _prototype API member name_. **/
	private accessed_name(member_access: ts.Expression, access_owner: ts.Node): string {
		if (this._expression_shape.is_property_access(member_access)) {
			return member_access.name.text;
		}
		if (!this._expression_shape.is_element_access(member_access)) {
			return "";
		}
		const argument = member_access.argumentExpression;
		if (argument === undefined) {
			return "";
		}
		return this._static_expression_values.value(argument, access_owner);
	}

	/** Responsibilities: _prototype mutations_. **/
	private prototype_call(call_expression: ts.CallExpression): boolean {
		const member_access = call_expression.expression;
		if (this._expression_shape.is_property_access(member_access)) {
			return this.prototype_member_receiver(member_access, call_expression);
		}
		if (!this._expression_shape.is_element_access(member_access)) {
			return false;
		}
		return this.prototype_member_receiver(member_access, call_expression);
	}

	/** Responsibilities: _prototype member receiver_. **/
	private prototype_member_receiver(member_access: ts.AccessExpression, call_expression: ts.CallExpression): boolean {
		if (this.accessed_name(member_access, call_expression) !== "setPrototypeOf") {
			return false;
		}
		if (this._object_aliases.receiver({ expression: member_access.expression, node: call_expression })) {
			return true;
		}
		return this._reflect_aliases.receiver({ expression: member_access.expression, node: call_expression });
	}

	/** Responsibilities: _prototype assignment target_. **/
	private prototype_assignment_target(assignment: ts.BinaryExpression): boolean {
		if (this.prototype_member_target(assignment.left)) {
			return true;
		}
		const left_chain = this._proxy_expressions.property_chain(assignment.left);
		if (left_chain.length < 2) {
			return false;
		}
		return this._alias_analysis.target(assignment, left_chain);
	}

	/** Responsibilities: _prototype increment target_. **/
	private increment_or_decrement(operator: ts.SyntaxKind, operand: ts.Expression): boolean {
		if (operator === SyntaxKind.PlusPlusToken) {
			return this.prototype_member_target(operand);
		}
		if (operator !== SyntaxKind.MinusMinusToken) {
			return false;
		}
		return this.prototype_member_target(operand);
	}

	/** Responsibilities: _prototype mutation dependencies_. **/
	public constructor(options: RuntimeBuiltinPredicatesOptions) {
		this._assignment_kinds = new Set([
			SyntaxKind.EqualsToken,
			SyntaxKind.PlusEqualsToken,
			SyntaxKind.MinusEqualsToken,
			SyntaxKind.AsteriskEqualsToken,
			SyntaxKind.SlashEqualsToken,
			SyntaxKind.PercentEqualsToken,
			SyntaxKind.AsteriskAsteriskEqualsToken,
			SyntaxKind.LessThanLessThanEqualsToken,
			SyntaxKind.GreaterThanGreaterThanEqualsToken,
			SyntaxKind.GreaterThanGreaterThanGreaterThanEqualsToken,
			SyntaxKind.AmpersandEqualsToken,
			SyntaxKind.BarEqualsToken,
			SyntaxKind.CaretEqualsToken,
		]);
		this._object_aliases = new TypeScriptExpressionAliases(
			"Object",
			options.declaration_index,
			options.expression_names,
			options.expression_adapters,
		);
		this._reflect_aliases = new TypeScriptExpressionAliases(
			"Reflect",
			options.declaration_index,
			options.expression_names,
			options.expression_adapters,
		);
		this._static_expression_values = options.static_expression_values;
		this._proxy_expressions = options.proxy_expressions;
		this._alias_analysis = options.alias_analysis;
		this._expression_shape = options.expression_adapters.shape;
		this._expression_wrappers = options.expression_adapters.wrappers;
	}

	/** Responsibilities: _prototype assignment recognition_. **/
	public prototype_assignment(candidate: ts.Node): boolean {
		if (this._expression_shape.is_call_expression(candidate) && this.prototype_call(candidate)) {
			return true;
		}
		if (this.prototype_update(candidate)) {
			return true;
		}
		if (!this._expression_shape.is_binary_expression(candidate)) {
			return false;
		}
		if (!this._assignment_kinds.has(candidate.operatorToken.kind)) {
			return false;
		}
		return this.prototype_assignment_target(candidate);
	}

	/** Responsibilities: _prototype update recognition_. **/
	public prototype_update(candidate: ts.Node): boolean {
		if (this._expression_wrappers.is_prefix_unary(candidate)) {
			return this.increment_or_decrement(candidate.operator, candidate.operand);
		}
		if (!this._expression_wrappers.is_postfix_unary(candidate)) {
			return false;
		}
		return this.increment_or_decrement(candidate.operator, candidate.operand);
	}
}
