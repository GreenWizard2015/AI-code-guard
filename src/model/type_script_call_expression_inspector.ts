import type { TypeScriptCallExpressionInspectorOptions } from "src/model/typescript/types";
import type { TypeScriptStoredBindAliasContract } from "src/parser/analysis/protocols";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstControlStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import { TypeScriptMemberAliases } from "src/type_script_member_aliases";
import type { TypeScriptCallExpressionInspectorContract } from "src/typescript_analysis_protocols";
import type { TypeScriptMemberAliasesContract } from "src/typescript_runtime_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _expression shapes_, _invocation targets_. **/
export class TypeScriptCallExpressionInspector implements TypeScriptCallExpressionInspectorContract {
	private readonly _expression_aliases: TypeScriptExpressionAliasesContract;
	private readonly _stored_bind_aliases: TypeScriptStoredBindAliasContract;
	private readonly _static_expression_values: StaticExpressionValuesContract;
	private readonly _member_aliases: TypeScriptMemberAliasesContract;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _control_statements: TypeScriptAstControlStatementAdapterProtocol;
	private readonly _empty_expressions: readonly ts.Expression[];

	/** Responsibilities: _bind reference classification_. **/
	private is_bind_reference(reference_candidate: ts.Expression): boolean {
		if (this._expression_shape.is_identifier(reference_candidate)) {
			return true;
		}
		return this._expression_shape.is_property_access(reference_candidate);
	}

	/** Responsibilities: _bind literal classification_. **/
	private is_bind_literal(argument: ts.Expression): boolean {
		if (this._expression_literals.is_string_literal(argument)) {
			return true;
		}
		return this._expression_literals.static_template({ node: argument }).map(
			() => true,
			() => false,
		);
	}

	/** Responsibilities: _bind context classification_. **/
	private has_dynamic_context(context: ts.Expression): boolean {
		if (this._expression_shape.is_object_literal(context)) {
			return false;
		}
		return !this._expression_shape.is_array_literal(context);
	}

	/** Responsibilities: _bind source resolution_. **/
	private bind_source(source_expression: ts.Expression): ts.Expression[] {
		const current = this._expression_aliases.unwrapped(source_expression);
		if (this.is_bind_reference(current)) {
			return [current];
		}
		if (!this._expression_shape.is_element_access(current)) {
			return [];
		}
		const argument = current.argumentExpression;
		if (this.is_bind_literal(argument)) {
			return [current];
		}
		return [];
	}

	/** Responsibilities: _bind context validation_. **/
	private has_context(node: ts.CallExpression): boolean {
		if (node.arguments.length === 0) {
			return false;
		}
		const argument = node.arguments.at(0);
		if (argument === undefined) {
			return false;
		}
		let context = argument;
		while (this._expression_wrappers.is_satisfies_expression(context)) {
			context = context.expression;
		}
		return this.has_dynamic_context(context);
	}

	/** Responsibilities: _resolution direct values declared_. **/
	private declaration_value(declaration: ts.VariableDeclaration): readonly ts.Expression[] {
		if (declaration.initializer !== undefined) {
			return [declaration.initializer];
		}
		return this._empty_expressions;
	}

	/** Responsibilities: _resolution expressions output output_. **/
	private return_value(node: ts.ReturnStatement): readonly ts.Expression[] {
		if (node.expression !== undefined) {
			return [node.expression];
		}
		return this._empty_expressions;
	}

	/** Responsibilities: _field initialization_. **/
	public constructor(options: TypeScriptCallExpressionInspectorOptions) {
		const {
			declaration_index,
			stored_bind_aliases,
			static_expression_values,
			expression_aliases,
			expression_names,
			ast_adapters,
		} = options;
		this._empty_expressions = [];
		this._expression_aliases = expression_aliases;
		this._stored_bind_aliases = stored_bind_aliases;
		this._static_expression_values = static_expression_values;
		this._expression_shape = ast_adapters.expressions.shape;
		this._expression_wrappers = ast_adapters.expressions.wrappers;
		this._expression_literals = ast_adapters.expressions.literals;
		this._members = ast_adapters.declarations.members;
		this._control_statements = ast_adapters.statements.control;
		this._member_aliases = new TypeScriptMemberAliases(
			"*",
			(expression, node) => this._static_expression_values.value(expression, node),
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
	}

	/** Responsibilities: _collection direct value expressions_. **/
	public direct_value_expression(value_site: ts.Node): readonly ts.Expression[] {
		if (this._expression_shape.is_property_assignment(value_site)) {
			return [value_site.initializer];
		}
		if (this._members.is_variable_declaration(value_site)) {
			return this.declaration_value(value_site);
		}
		if (this._members.is_parameter(value_site) && value_site.initializer !== undefined) {
			return [value_site.initializer];
		}
		if (this._control_statements.is_return_statement(value_site)) {
			return this.return_value(value_site);
		}
		if (this._expression_shape.is_binary_expression(value_site)) {
			return [value_site.right];
		}
		return this._empty_expressions;
	}

	/** Responsibilities: _bind usage classification_. **/
	public bind_call(call_candidate: ts.Node): boolean {
		if (!this._expression_shape.is_call_expression(call_candidate)) {
			return false;
		}
		const expression = this._expression_aliases.unwrapped(call_candidate.expression);
		return this._stored_bind_aliases.matches(
			call_candidate,
			expression,
			this._member_aliases,
			(expression_value, source_node) => this._static_expression_values.value(expression_value, source_node),
		);
	}

	/** Responsibilities: _resolution target callable expression_. **/
	public bind_target(node: ts.CallExpression): ts.Expression[] {
		const expression = node.expression;
		if (!this._stored_bind_aliases.target_member(expression, node)) {
			return [];
		}
		if (!this._expression_shape.is_property_access(expression)) {
			return [];
		}
		if (!this.has_context(node)) {
			return [];
		}
		return this.bind_source(expression.expression);
	}
}
