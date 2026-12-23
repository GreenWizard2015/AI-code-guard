import type {
	ConstructorExpressionRulesAdapterProtocol,
	ConstructorRulesContract,
} from "src/parser/analysis/protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstControlStatementAdapterProtocol,
	TypeScriptAstLoopStatementAdapterProtocol,
} from "src/type_script_ast_statement_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _constructor statement policy_, _decision memoization_. **/
export class ConstructorRules implements ConstructorRulesContract {
	private readonly _expression_rules: ConstructorExpressionRulesAdapterProtocol;
	private readonly _loop_statements: TypeScriptAstLoopStatementAdapterProtocol;
	private readonly _control_statements: TypeScriptAstControlStatementAdapterProtocol;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _statement_results: WeakMap<ts.Statement, boolean>;

	/** Responsibilities: _variable statement policy_. **/
	private constructor_variable_allowed(statement: ts.VariableStatement): boolean {
		return statement.declarationList.declarations.every((item) => {
			if (item.initializer === undefined) {
				return true;
			}
			return this._expression_rules.expression_allowed(item.initializer);
		});
	}

	/** Responsibilities: _constructor block policy_. **/
	private constructor_block_allowed(statement: ts.Block): boolean {
		for (const item of statement.statements) {
			if (!this.statement_allowed(item)) {
				return false;
			}
		}
		return true;
	}

	/** Responsibilities: _constructor conditional policy_. **/
	private constructor_if_allowed(statement: ts.IfStatement): boolean {
		if (!this.statement_allowed(statement.thenStatement)) {
			return false;
		}
		if (statement.elseStatement) {
			return this.statement_allowed(statement.elseStatement);
		}
		return true;
	}

	/** Responsibilities: _constructor statement classification_. **/
	private evaluate_statement(statement: ts.Statement): boolean {
		if (this._loop_statements.is_block(statement)) {
			return this.constructor_block_allowed(statement);
		}
		if (this._control_statements.is_throw_statement(statement)) {
			return true;
		}
		if (this._control_statements.is_if_statement(statement)) {
			return this.constructor_if_allowed(statement);
		}
		if (this._control_statements.is_expression_statement(statement)) {
			return this._expression_rules.expression_allowed(statement.expression);
		}
		if (this._member_declarations.is_variable_statement(statement)) {
			return this.constructor_variable_allowed(statement);
		}
		return false;
	}

	/** Responsibilities: _constructor policy initialization_. **/
	public constructor(
		ast_adapters: TypeScriptAstAdapterDependencies,
		expression_rules: ConstructorExpressionRulesAdapterProtocol,
	) {
		this._expression_rules = expression_rules;
		this._loop_statements = ast_adapters.statements.loops;
		this._control_statements = ast_adapters.statements.control;
		this._member_declarations = ast_adapters.declarations.members;
		this._statement_results = new WeakMap<ts.Statement, boolean>();
	}

	/** Responsibilities: _constructor statement policy_. **/
	public statement_allowed(statement: ts.Statement): boolean {
		const cached = this._statement_results.get(statement);
		if (cached !== undefined) {
			return cached;
		}
		const result = this.evaluate_statement(statement);
		this._statement_results.set(statement, result);
		return result;
	}
}
