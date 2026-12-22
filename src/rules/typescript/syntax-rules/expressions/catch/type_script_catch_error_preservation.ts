import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleExpressionConstructionAdapterProtocol, TypeScriptModuleExpressionShapeAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptAstControlStatementAdapterProtocol,
	TypeScriptAstLoopStatementAdapterProtocol,
} from "src/type_script_ast_statement_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _caught error preservation_, _catch guard matching_. **/
export class TypeScriptCatchErrorPreservation {
	private readonly _clause: ts.CatchClause;
	private readonly _expressions: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _construction: TypeScriptModuleExpressionConstructionAdapterProtocol;
	private readonly _type_expression_shape: TypeScriptModuleExpressionShapeAdapterProtocol;
	private readonly _control: TypeScriptAstControlStatementAdapterProtocol;
	private readonly _loops: TypeScriptAstLoopStatementAdapterProtocol;

	/** Responsibilities: _caught error identifier_. **/
	private caught_error_name(): string {
		const variable = this._clause.variableDeclaration;
		if (variable === undefined) {
			return "";
		}
		if (!this._expressions.is_identifier(variable.name)) {
			return "";
		}
		return variable.name.getText();
	}

	/** Responsibilities: _error cause property classification_. **/
	private cause_property(property: ts.ObjectLiteralElementLike): boolean {
		return this._type_expression_shape.property_assignment(property).visit(
			(assignment) => {
				const has_cause_name = this._expressions.is_identifier(assignment.name) && assignment.name.text === "cause";
				if (!has_cause_name) {
					return false;
				}
				const references_caught_error = this._expressions.is_identifier(assignment.initializer) &&
					assignment.initializer.text === this.caught_error_name();
				return references_caught_error;
			},
			() => false,
		);
	}

	/** Responsibilities: _error cause argument classification_. **/
	private cause_argument(argument: ts.Expression): boolean {
		return this._type_expression_shape.object_literal_expression(argument).visit(
			(object_literal) => object_literal.properties.some((property) => this.cause_property(property)),
			() => false,
		);
	}

	/** Responsibilities: _caught error identity_. **/
	private error_is_preserved(error_value: ts.Expression): boolean {
		if (this._expressions.is_identifier(error_value)) {
			return error_value.text === this.caught_error_name();
		}
		return this._construction.new_expression(error_value).visit(
					(new_expression) => {
						const arguments_list = new_expression.arguments;
						if (arguments_list === undefined) {
							return false;
						}
						return arguments_list.some((argument) => this.cause_argument(argument));
					},
					() => false,
				);
	}

	/** Responsibilities: _caught error throw preservation_. **/
	private preserves_throw(throw_node: ts.Statement): boolean {
		if (!this._control.is_throw_statement(throw_node)) {
			return false;
		}
		const expression = throw_node.expression;
		return expression !== undefined && this.error_is_preserved(expression);
	}

	/** Responsibilities: _finally error preservation_. **/
	private preserves_finally(try_node: ts.Statement): boolean {
		if (!this._control.is_try_statement(try_node)) {
			return false;
		}
		const finally_block = try_node.finallyBlock;
		return finally_block !== undefined && this.preserves_statement(finally_block);
	}

	/** Responsibilities: _block error preservation_. **/
	private preserves_block(block_node: ts.Statement): boolean {
		if (!this._loops.is_block(block_node)) {
			return false;
		}
		const final_statement = block_node.statements.at(-1);
		return final_statement !== undefined && this.preserves_statement(final_statement);
	}

	/** Responsibilities: _caught error preservation initialization_. **/
	public constructor(clause: ts.CatchClause, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._clause = clause;
		this._expressions = ast_adapters.expressions.shape;
		this._construction = ast_adapters.typescript.expression_construction;
		this._type_expression_shape = ast_adapters.typescript.expression_shape;
		this._control = ast_adapters.statements.control;
		this._loops = ast_adapters.statements.loops;
	}

	/** Responsibilities: _error type guard matching_. **/
	public matches_error_guard(condition: ts.Expression): boolean {
		return this._construction.binary_expression(condition).visit(
			(binary_expression) => {
				if (binary_expression.operatorToken.kind !== ts.SyntaxKind.InstanceOfKeyword) {
					return false;
				}
			const caught_name = this._expressions.is_identifier(binary_expression.left);
			if (!caught_name) {
				return false;
			}
			return binary_expression.left.text === this.caught_error_name();
			},
			() => false,
		);
	}

	/** Responsibilities: _catch statement preservation_. **/
	public preserves_statement(candidate_statement: ts.Statement): boolean {
		if (this.preserves_throw(candidate_statement)) {
			return true;
		}
		if (this.preserves_finally(candidate_statement)) {
			return true;
		}
		return this.preserves_block(candidate_statement);
	}
}
