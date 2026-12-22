import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { FakeObjectContract, ObjectCallableAliasesContract } from "src/shared_services_protocols";
import type { ObjectLiteralAliasesContract } from "src/shared_services_protocols";
import type { TypeScriptAstDeclarationAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { ObjectCallableExpressionDependencies } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/types";
import ts from "typescript";

/** Responsibilities: _conditional callable detection_, _indexed callback detection_. **/
export class ObjectCallableExpression {
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _fake_object: FakeObjectContract;
	private readonly _object_aliases: ObjectLiteralAliasesContract;
	private readonly _callable_aliases: ObjectCallableAliasesContract;
	private readonly _return_statement: ts.ReturnStatement;
	private readonly _declaration_adapters: TypeScriptAstDeclarationAdapterDependencies;
	private readonly _expression_adapters: TypeScriptAstExpressionAdapterDependencies;
	private readonly _typescript_adapters: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _callable function initializer_. **/
	private callable_initializer(initializer: ts.Expression): boolean {
		if (this._declaration_adapters.callables.is_arrow_function(initializer)) {
			return true;
		}
		return this._declaration_adapters.callables.is_function_expression(initializer);
	}

	/** Responsibilities: _callable object member_. **/
	private callable_member(property: ts.ObjectLiteralElementLike): boolean {
		if (this._declaration_adapters.callables.is_method_declaration(property)) {
			return true;
		}
		if (this._declaration_adapters.callables.is_get_accessor(property)) {
			return true;
		}
		return this._declaration_adapters.callables.is_set_accessor(property);
	}

	/** Responsibilities: _conditional callable detection_. **/
	private conditional(condition: ts.Expression): boolean {
		return this._typescript_adapters.expression_construction.conditional_expression(condition).visit(
			(conditional_expression) =>
				this.matches(conditional_expression.whenTrue) || this.matches(conditional_expression.whenFalse),
			() => false,
		);
	}

	/** Responsibilities: _logical operator classification_. **/
	private logical_operator(expression: ts.BinaryExpression): boolean {
		if (expression.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
			return true;
		}
		if (expression.operatorToken.kind === ts.SyntaxKind.BarBarToken) {
			return true;
		}
		if (expression.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken) {
			return true;
		}
		return expression.operatorToken.kind === ts.SyntaxKind.CommaToken;
	}

	/** Responsibilities: _logical callable objects_. **/
	private logical(binary_expression: ts.Expression): boolean {
		return this._typescript_adapters.expression_construction.binary_expression(binary_expression).visit(
			(binary) => this.logical_operator(binary) && (this.matches(binary.left) || this.matches(binary.right)),
			() => false,
		);
	}

	/** Responsibilities: _array access index_. **/
	private array_index(expression: ts.ElementAccessExpression): number {
		if (expression.argumentExpression === undefined) {
			return -1;
		}
		const key = this._expression_names.unwrap_transparent_expression(expression.argumentExpression);
		if (!this._expression_adapters.literals.is_numeric_literal(key)) {
			return -1;
		}
		return Number(key.text);
	}

	/** Responsibilities: _indexed callable object_. **/
	private array_access(indexed_expression: ts.Expression): boolean {
		return this._typescript_adapters.expression_construction.element_access_expression(indexed_expression).visit(
			(element_access) => {
				const index = this.array_index(element_access);
				if (index < 0) {
					return false;
				}
				const target = this._expression_names.unwrap_transparent_expression(element_access.expression);
				if (!this._expression_adapters.shape.is_array_literal(target)) {
					return false;
				}
				const value = target.elements[index];
				return value !== undefined && this.matches(value);
			},
			() => false,
		);
	}

	/** Responsibilities: _property callback detection_. **/
	private property_assignment(property: ts.PropertyAssignment): boolean {
		const initializer = this._expression_names.unwrap_transparent_expression(property.initializer);
		if (this.callable_initializer(initializer)) {
			return true;
		}
		if (!this._expression_adapters.shape.is_identifier(initializer)) {
			return false;
		}
		return this._callable_aliases.contains(initializer, this._return_statement);
	}

	/** Responsibilities: _spread callable object_. **/
	private spread_assignment(property: ts.SpreadAssignment): boolean {
		const expression = this._expression_names.unwrap_transparent_expression(property.expression);
		if (this._fake_object.fake_object(expression)) {
			return true;
		}
		return this._object_aliases.contains(expression, this._return_statement);
	}

	/** Responsibilities: _callable object property_. **/
	private property(property: ts.ObjectLiteralElementLike): boolean {
		if (this.callable_member(property)) {
			return true;
		}
		if (this._expression_adapters.shape.is_shorthand_assignment(property)) {
			return this._callable_aliases.contains(property.name, this._return_statement);
		}
		const property_assignment = this._typescript_adapters.expression_shape.property_assignment(property).visit(
			(assignment) => this.property_assignment(assignment),
			() => undefined,
		);
		if (property_assignment !== undefined) {
			return property_assignment;
		}
		if (this._expression_adapters.shape.is_spread_assignment(property)) {
			return this.spread_assignment(property);
		}
		return false;
	}

	/** Responsibilities: _callable object dependencies_. **/
	public constructor(
		dependencies: ObjectCallableExpressionDependencies,
	) {
		this._declaration_adapters = dependencies.ast_adapters.declarations;
		this._expression_adapters = dependencies.ast_adapters.expressions;
		this._typescript_adapters = dependencies.ast_adapters.typescript;
		this._expression_names = dependencies.expression_names;
		this._fake_object = dependencies.fake_object;
		this._object_aliases = dependencies.object_aliases;
		this._callable_aliases = dependencies.callable_aliases;
		this._return_statement = dependencies.return_statement;
	}

	/** Responsibilities: _callable object expression_. **/
	public matches(candidate_expression: ts.Expression): boolean {
		const current = this._expression_names.unwrap_transparent_expression(candidate_expression);
		if (this._expression_adapters.shape.is_identifier(current)) {
			return this._object_aliases.contains(current, this._return_statement);
		}
		if (this.array_access(current)) {
			return true;
		}
		if (this.conditional(current)) {
			return true;
		}
		if (this.logical(current)) {
			return true;
		}
		return this._typescript_adapters.expression_shape.object_literal_expression(current).visit(
			(object_literal) => object_literal.properties.some((property) => this.property(property)),
			() => false,
		);
	}

	/** Responsibilities: _callable object match result_. **/
	public matches_return(): boolean {
		const expression = this._return_statement.expression;
		if (expression === undefined) {
			return false;
		}
		return this.matches(expression);
	}
}
