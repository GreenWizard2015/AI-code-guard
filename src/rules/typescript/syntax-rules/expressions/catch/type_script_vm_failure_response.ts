import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstControlStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _caught error matching_, _VM failure response classification_. **/
export class TypeScriptVmFailureResponse {
	private readonly _clause: ts.CatchClause;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _control_statements: TypeScriptAstControlStatementAdapterProtocol;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _caught error conversion_. **/
	private is_caught_error(expression: ts.Expression): boolean {
		const binding = this._clause.variableDeclaration;
		if (binding === undefined) {
			return false;
		}
		if (!this._expression_shape.is_identifier(binding.name)) {
			return false;
		}
		if (!this._expression_shape.is_identifier(expression)) {
			return false;
		}
		return expression.text === binding.name.text;
	}

	/** Responsibilities: _caught error string conversion_. **/
	private stringifies_caught_error(expression: ts.Expression): boolean {
		return this._typescript.expression_construction.call_expression(expression).visit(
			(call) => {
				if (!this._expression_shape.is_identifier(call.expression)) {
					return false;
				}
				if (call.expression.text !== "String" || call.arguments.length !== 1) {
					return false;
				}
				for (const argument of call.arguments) {
					return this.is_caught_error(argument);
				}
				return false;
			},
			() => false,
		);
	}

	/** Responsibilities: _completed VM failure classification_. **/
	private is_done_property(property: ts.ObjectLiteralElementLike): boolean {
		return this._typescript.expression_shape.property_assignment(property).visit(
			(assignment) => {
				if (!this._expression_shape.is_identifier(assignment.name)) {
					return false;
				}
				return assignment.name.text === "done" && assignment.initializer.kind === ts.SyntaxKind.TrueKeyword;
			},
			() => false,
		);
	}

	/** Responsibilities: _VM error result classification_. **/
	private is_error_property(property: ts.ObjectLiteralElementLike): boolean {
		return this._typescript.expression_shape.property_assignment(property).visit(
			(assignment) => {
				if (!this._expression_shape.is_identifier(assignment.name)) {
					return false;
				}
				if (assignment.name.text !== "error") {
					return false;
				}
				return this.stringifies_caught_error(assignment.initializer);
			},
			() => false,
		);
	}

	/** Responsibilities: _VM result field classification_. **/
	private has_failure_fields(result: ts.ObjectLiteralExpression): boolean {
		let has_done = false;
		let has_error = false;
		for (const property of result.properties) {
			if (this.is_done_property(property)) {
				has_done = true;
			}
			if (this.is_error_property(property)) {
				has_error = true;
			}
		}
		return has_done && has_error;
	}

	/** Responsibilities: _failure response classification_. **/
	public constructor(clause: ts.CatchClause, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._clause = clause;
		this._expression_shape = ast_adapters.expressions.shape;
		this._control_statements = ast_adapters.statements.control;
		this._typescript = ast_adapters.typescript;
	}

	/** Responsibilities: _failure assignment classification_. **/
	public stores_failure(statement: ts.Statement): boolean {
		if (!this._control_statements.is_expression_statement(statement)) {
			return false;
		}
		return this._typescript.expression_construction.binary_expression(statement.expression).visit(
			(assignment) => {
				if (assignment.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
					return false;
				}
				if (!this._expression_shape.is_property_access(assignment.left)) {
					return false;
				}
				if (assignment.left.expression.kind !== ts.SyntaxKind.ThisKeyword) {
					return false;
				}
				return this.stringifies_caught_error(assignment.right);
			},
			() => false,
		);
	}

	/** Responsibilities: _failure return classification_. **/
	public returns_failure(statement: ts.Statement): boolean {
		if (!this._control_statements.is_return_statement(statement)) {
			return false;
		}
		const expression = statement.expression;
		if (expression === undefined) {
			return false;
		}
		if (this.stringifies_caught_error(expression)) {
			return true;
		}
		return this._typescript.expression_shape.object_literal_expression(expression).visit(
			(object_literal) => this.has_failure_fields(object_literal),
			() => false,
		);
	}
}
