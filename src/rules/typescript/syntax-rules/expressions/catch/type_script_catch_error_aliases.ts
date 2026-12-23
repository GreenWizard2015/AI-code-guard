import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstTraversalAdapterProtocol,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstControlStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _caught error text aliases_, _caught error reference matching_. **/
export class TypeScriptCatchErrorAliases {
	private readonly _error_name: string;
	private readonly _statements: ts.NodeArray<ts.Statement>;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _control_statements: TypeScriptAstControlStatementAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _direct error reference classification_. **/
	private direct_error_reference(identifier_candidate: ts.Node): boolean {
		if (!this._expression_shape.is_identifier(identifier_candidate)) {
			return false;
		}
		if (identifier_candidate.text !== this._error_name) {
			return false;
		}
		return this._expression_wrappers.is_expression(identifier_candidate);
	}

	/** Responsibilities: _conditional error reference lookup_. **/
	private conditional_uses_error(statement: ts.IfStatement): boolean {
		if (this.node_uses_error(statement.thenStatement)) {
			return true;
		}
		const else_statement = statement.elseStatement;
		return else_statement !== undefined && this.node_uses_error(else_statement);
	}

	/** Responsibilities: _child error reference traversal_. **/
	private child_uses_error(parent_node: ts.Node): boolean {
		let uses_error = false;
		this._traversal.for_each_child(parent_node, (child) => {
			uses_error = this.node_uses_error(child) || uses_error;
		});
		return uses_error;
	}

	/** Responsibilities: _error string conversion_. **/
	private stringifies_error(candidate_expression: ts.Expression): boolean {
		return this._typescript.expression_construction.call_expression(candidate_expression).visit(
			(call) => {
				if (!this._expression_shape.is_identifier(call.expression)) {
					return false;
				}
				if (call.expression.text !== "String") {
					return false;
				}
				return call.arguments.some((argument) => {
					return this._expression_shape.is_identifier(argument) && argument.text === this._error_name;
				});
			},
			() => false,
		);
	}

	/** Responsibilities: _error text alias classification_. **/
	private error_alias(declaration: ts.VariableDeclaration): boolean {
		if (!this._expression_shape.is_identifier(declaration.name)) {
			return false;
		}
		if (declaration.initializer === undefined) {
			return false;
		}
		return this.stringifies_error(declaration.initializer);
	}

	/** Responsibilities: _handler error references_. **/
	private node_uses_error(candidate_node: ts.Node): boolean {
		if (this.direct_error_reference(candidate_node)) {
			return true;
		}
		if (this._control_statements.is_if_statement(candidate_node)) {
			return this.conditional_uses_error(candidate_node);
		}
		return this.child_uses_error(candidate_node);
	}

	/** Responsibilities: _error alias index initialization_. **/
	public constructor(clause: ts.CatchClause, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._expression_shape = ast_adapters.expressions.shape;
		this._expression_wrappers = ast_adapters.expressions.wrappers;
		this._member_declarations = ast_adapters.declarations.members;
		this._control_statements = ast_adapters.statements.control;
		this._traversal = ast_adapters.compiler.traversal;
		this._typescript = ast_adapters.typescript;
		const declaration = clause.variableDeclaration;
		if (declaration !== undefined && this._expression_shape.is_identifier(declaration.name)) {
			this._error_name = declaration.name.text;
		} else {
			this._error_name = "";
		}
		this._statements = clause.block.statements;
	}

	/** Responsibilities: _caught error alias lookup_. **/
	public includes(alias_name: string): boolean {
		for (const statement of this._statements) {
			if (!this._member_declarations.is_variable_statement(statement)) {
				continue;
			}
			for (const declaration of statement.declarationList.declarations) {
				if (!this._expression_shape.is_identifier(declaration.name)) {
					continue;
				}
				if (declaration.name.text !== alias_name) {
					continue;
				}
				if (this.error_alias(declaration)) {
					return true;
				}
			}
		}
		return false;
	}

	/** Responsibilities: _caught error reference matching_. **/
	public references(reference: ts.Expression): boolean {
		if (this._expression_shape.is_identifier(reference)) {
			return reference.text === this._error_name || this.includes(reference.text);
		}
		return this.stringifies_error(reference);
	}

	/** Responsibilities: _caught error handler references_. **/
	public used_in_handler(): boolean {
		if (this._error_name.length === 0) {
			return false;
		}
		return this._statements.some((statement) => this.node_uses_error(statement));
	}
}
