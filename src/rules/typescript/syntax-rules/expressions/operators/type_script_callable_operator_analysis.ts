import { CONSTRUCTOR_NAME, METRIC_KIND_FUNCTION } from "src/constants";
import { TYPESCRIPT_PROTOTYPE_NAME } from "src/constants";
import type { TypeScriptConditionExpressionContract } from "src/parser/internals/protocols";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptStaticExpressionOperations } from "src/parser/type_script_static_expression_operations";
import { TypeScriptStaticExpressionValues } from "src/parser/type_script_static_expression_values";
import type { TypeScriptCallableOperatorAnalysisContract } from "src/rules/typescript/syntax-rules/expressions/operators/types";
import type { TypeScriptCallableOperatorAnalysisOptions } from "src/rules/typescript/syntax-rules/expressions/operators/types";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import { TypeScriptMemberAliases } from "src/type_script_member_aliases";
import type {
	TypeScriptExpressionAliasesContract,
	TypeScriptMemberAliasesContract,
} from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _callable feature analysis_, _constructor identity analysis_, _prototype check analysis_. **/
export class TypeScriptCallableOperatorAnalysis implements TypeScriptCallableOperatorAnalysisContract {
	private readonly _condition_expression: TypeScriptConditionExpressionContract;
	private readonly _comparison_operators: ReadonlySet<ts.SyntaxKind>;
	private readonly _callable_feature_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _expression_aliases: TypeScriptExpressionAliasesContract;
	private readonly _static_expression_values: StaticExpressionValuesContract;
	private readonly _member_aliases: TypeScriptMemberAliasesContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _static member name resolution_. **/
	private member_name(member_expression: ts.Expression, owner_node: ts.Node): string {
		return this._typescript.expression_shape.property_access_expression(member_expression).visit(
			(property_access) => property_access.name.text,
			() =>
				this._typescript.expression_construction.element_access_expression(member_expression).visit(
					(element_access) => {
						const argument = element_access.argumentExpression;
						if (argument === undefined) {
							return "";
						}
						return this._static_expression_values.value(argument, owner_node);
					},
					() => "",
					),
			);
	}

	/** Responsibilities: _project function matching_. **/
	private project_function_check(typeof_expression: ts.TypeOfExpression, function_name: string): boolean {
		if (function_name !== METRIC_KIND_FUNCTION) {
			return false;
		}
		const expression = this._expression_aliases.unwrapped(typeof_expression.expression);
		return this._typescript.expression_shape.property_access_expression(expression).visit(
			() => true,
			() =>
				this._typescript.expression_construction.element_access_expression(expression).visit(
					(element_access) => this.member_name(element_access, typeof_expression).length > 0,
					() =>
						this._typescript.syntax.identifier(expression).visit(
							(identifier) =>
								this._member_aliases.member({ expression: identifier, node: typeof_expression }),
							() => false,
					),
				),
		);
	}

	/** Responsibilities: _typeof function comparison_. **/
	private function_comparison(left: ts.Expression, right: ts.Expression): boolean {
		return this._typescript.expression_shape.type_of_expression(left).visit(
			(left_typeof) =>
				this.project_function_check(left_typeof, this._static_expression_values.value(right, left_typeof)),
			() =>
				this._typescript.expression_shape.type_of_expression(right).visit(
					(right_typeof) =>
						this.project_function_check(right_typeof, this._static_expression_values.value(left, right_typeof)),
					() => false,
				),
		);
	}

	/** Responsibilities: _function comparison matching_. **/
	private has_function_comparison(candidate_expression: ts.Expression): boolean {
		return this._typescript.expression_construction.binary_expression(candidate_expression).visit(
			(binary_expression) => {
				const comparison_operator = this._comparison_operators.has(binary_expression.operatorToken.kind);
				return comparison_operator && this.function_comparison(binary_expression.left, binary_expression.right);
			},
			() => false,
		);
	}

	/** Responsibilities: _nested callable matching_. **/
	private has_callable_child(expression: ts.Expression): boolean {
		let found = false;
		expression.forEachChild((child) => {
			if (found) {
				return;
			}
			this._typescript.expression_construction.expression(child).visit(
				(expression) => {
					found = this.callable_check(expression);
				},
				() => undefined,
			);
		});
		return found;
	}

	/** Responsibilities: _callable condition traversal_. **/
	private callable_check(candidate_expression: ts.Expression): boolean {
		const current = this._condition_expression.unwrap(candidate_expression);
		if (this.has_function_comparison(current)) {
			return true;
		}
		return this.has_callable_child(current);
	}

	/** Responsibilities: _for statement callable condition_. **/
	private for_statement_condition(statement: ts.ForStatement): boolean {
		if (statement.condition === undefined) {
			return false;
		}
		return this.callable_check(statement.condition);
	}

	/** Responsibilities: _callable feature condition selection_. **/
	private callable_feature_condition(feature_node: ts.Node): boolean {
		return this._typescript.statement.for_statement(feature_node).visit(
			(statement) => this.for_statement_condition(statement),
			() =>
				this._typescript.statement.if_statement(feature_node).visit(
					(statement) => this.callable_check(statement.expression),
					() =>
						this._typescript.statement.while_statement(feature_node).visit(
							(statement) => this.callable_check(statement.expression),
							() =>
								this._typescript.statement.post_condition_loop(feature_node).visit(
									(statement) => this.callable_check(statement.expression),
									() =>
										this._typescript.expression_construction.conditional_expression(feature_node).visit(
											(expression) => this.callable_check(expression.condition),
											() => {
												throw new Error("Unsupported callable feature node.");
											},
											),
									),
							),
					),
			);
	}

	/** Responsibilities: _prototype member matching_. **/
	private prototype_member(member_expression: ts.Expression): boolean {
		return this._typescript.expression_shape.property_access_expression(member_expression).visit(
			(property_access) => property_access.name.text === TYPESCRIPT_PROTOTYPE_NAME,
			() =>
				this._typescript.expression_construction.element_access_expression(member_expression).visit(
					(element_access) => {
						const argument = element_access.argumentExpression;
						if (argument === undefined) {
							return false;
						}
						return this._typescript.syntax.string_literal(argument).visit(
							(literal) => literal.text === TYPESCRIPT_PROTOTYPE_NAME,
							() => false,
						);
					},
					() => false,
				),
		);
	}

	/** Responsibilities: _callable analysis initialization_. **/
	public constructor(options: TypeScriptCallableOperatorAnalysisOptions) {
		this._typescript = options.ast_adapters.typescript;
		this._condition_expression = options.condition_expression;
		this._expression_aliases = new TypeScriptExpressionAliases(
			"",
			options.declaration_index,
			options.expression_names,
			options.ast_adapters.expressions,
		);
		this._static_expression_values = new TypeScriptStaticExpressionValues(
			new TypeScriptStaticExpressionOperations(options.expression_names, options.ast_adapters.expressions),
			options.scope_index,
			options.expression_names,
			this._expression_aliases,
			options.declaration_index,
		);
		this._member_aliases = new TypeScriptMemberAliases(
			"*",
			(member_expression, owner_node) => this._static_expression_values.value(member_expression, owner_node),
			options.declaration_index,
			options.expression_names,
			options.ast_adapters.expressions,
		);
		this._comparison_operators = new Set([
			ts.SyntaxKind.EqualsEqualsToken,
			ts.SyntaxKind.EqualsEqualsEqualsToken,
			ts.SyntaxKind.ExclamationEqualsToken,
			ts.SyntaxKind.ExclamationEqualsEqualsToken,
		]);
		this._callable_feature_kinds = new Set([
			ts.SyntaxKind.IfStatement,
			ts.SyntaxKind.WhileStatement,
			ts.SyntaxKind.DoStatement,
			ts.SyntaxKind.ForStatement,
			ts.SyntaxKind.ConditionalExpression,
		]);
	}

	/** Responsibilities: _constructor identity operand matching_. **/
	public constructor_identity_comparison(node: ts.BinaryExpression): boolean {
		return this._typescript.expression_shape.property_access_expression(node.left).visit(
			(property_access) =>
				property_access.name.text === CONSTRUCTOR_NAME &&
				this._typescript.syntax.identifier(node.right).visit(
					(identifier) => identifier.text.length > 0,
					() => false,
				),
			() => false,
		);
	}

	/** Responsibilities: _prototype call matching_. **/
	public prototype_check(call: ts.CallExpression): boolean {
		return this._typescript.expression_shape.property_access_expression(call.expression).visit(
			(property_access) =>
				property_access.name.text === "isPrototypeOf" && this.prototype_member(property_access.expression),
			() => false,
		);
	}

	/** Responsibilities: _callable feature classification_. **/
	public callable_feature(node: ts.Node): boolean {
		if (!this._callable_feature_kinds.has(node.kind)) {
			return false;
		}
		return this.callable_feature_condition(node);
	}
}
