import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _JSON parser failure handling_, _fallback response contract_. **/
export class TypeScriptJsonParseCatchBoundary {
	private readonly _clause: ts.CatchClause;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _JSON parser call classification_. **/
	private is_parse_call(expression: ts.Expression): boolean {
		return this._typescript.expression_construction.call_expression(expression).visit(
			(call) =>
				this._typescript.expression_shape.property_access_expression(call.expression).visit(
					(target) =>
						this._typescript.syntax.identifier(target.expression).visit(
							(identifier) => identifier.text === "JSON" && target.name.text === "parse",
							() => false,
						),
					() => false,
				),
			() => false,
		);
	}

	/** Responsibilities: _JSON parser statement classification_. **/
	private is_parse_statement(statement: ts.Statement): boolean {
		return this._typescript.statement.return_statement(statement).visit(
			(return_statement) => {
				const expression = return_statement.expression;
				if (expression === undefined) {
					return false;
				}
				return this.is_parse_call(expression);
			},
			() => false,
		);
	}

	/** Responsibilities: _fallback response field classification_. **/
	private has_response_fields(result: ts.ObjectLiteralExpression): boolean {
		const field_names = new Set<string>();
		for (const property of result.properties) {
			this._typescript.expression_shape.property_assignment(property).visit(
				(assignment) =>
					this._typescript.syntax.identifier(assignment.name).visit(
						(identifier) => {
							field_names.add(identifier.text);
						},
						() => undefined,
					),
				() => undefined,
			);
		}
		return field_names.has("stdout") && field_names.has("exit_code");
	}

	/** Responsibilities: _catch clause state_. **/
	public constructor(clause: ts.CatchClause, typescript: TypeScriptModuleAdapterDependencies) {
		this._clause = clause;
		this._typescript = typescript;
	}

	/** Responsibilities: _JSON parser operation classification_. **/
	public parse_operation(): boolean {
		const parent = this._clause.parent;
		return this._typescript.statement.try_statement(parent).visit(
			(statement) => {
				if (statement.tryBlock.statements.length !== 1) {
					return false;
				}
				for (const try_statement of statement.tryBlock.statements) {
					return this.is_parse_statement(try_statement);
				}
				return false;
			},
			() => false,
		);
	}

	/** Responsibilities: _failure response classification_. **/
	public failure_result(): boolean {
		const statements = this._clause.block.statements;
		if (statements.length !== 1) {
			return false;
		}
		for (const statement of statements) {
			return this._typescript.statement.return_statement(statement).visit(
				(return_statement) => {
					const expression = return_statement.expression;
					if (expression === undefined) {
						return false;
					}
					return this._typescript.expression_shape.object_literal_expression(expression).visit(
						(object_literal) => this.has_response_fields(object_literal),
						() => false,
					);
				},
				() => false,
			);
		}
		return false;
	}
}
