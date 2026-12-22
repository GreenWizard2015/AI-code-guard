import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleExpressionConstructionAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import type {
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstControlStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import type {
	CatchBranchSelection,
	CatchCallGuardRequest,
	CatchGuardRequest,
	CatchErrorAliasesContract,
	CatchErrorPreservationContract,
} from "src/rules/typescript/syntax-rules/expressions/catch/protocols";
import { TypeScriptCatchErrorPreservation } from "src/rules/typescript/syntax-rules/expressions/catch/type_script_catch_error_preservation";
import ts from "typescript";

/** Responsibilities: _catch error preservation_, _catch recovery classification_. **/
export class TypeScriptCatchRecoveryAnalysis {
	private readonly _statements: ts.NodeArray<ts.Statement>;
	private readonly _error_aliases: CatchErrorAliasesContract;
	private readonly _error_preservation: CatchErrorPreservationContract;
	private readonly _expressions: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	private readonly _construction: TypeScriptModuleExpressionConstructionAdapterProtocol;
	private readonly _control: TypeScriptAstControlStatementAdapterProtocol;

	/** Responsibilities: _error-preserving branch_. **/
	private preserved_branch(branch_selection: CatchBranchSelection): boolean {
		if (branch_selection.preserve_when_true) {
			return this._error_preservation.preserves_statement(branch_selection.conditional.thenStatement);
		}
		const unmatched_branch = branch_selection.conditional.elseStatement;
		if (unmatched_branch === undefined) {
			return false;
		}
		return this._error_preservation.preserves_statement(unmatched_branch);
	}

	/** Responsibilities: _guarded exception flow_. **/
	private call_guard_throws(call_request: CatchCallGuardRequest): boolean {
		const references_error = call_request.guard_call.arguments.some(
			(argument: ts.Expression) => this._error_aliases.references(argument),
		);
		if (!references_error) {
			return false;
		}
		return this.preserved_branch(call_request.branch);
	}

	/** Responsibilities: _specific error branch preservation_. **/
	private guard_preserves_error(guard_request: CatchGuardRequest): boolean {
		return this._construction.call_expression(guard_request.condition).visit(
			(call) => this.call_guard_throws({ branch: guard_request.branch, guard_call: call }),
			() =>
				this._error_preservation.matches_error_guard(guard_request.condition) &&
				this.preserved_branch(guard_request.branch),
		);
	}

	/** Responsibilities: _recovery delegation_. **/
	private delegates_recovery(recovery_statement: ts.ExpressionStatement): boolean {
		return this._construction.call_expression(recovery_statement.expression).visit(
			(call) => {
				if (!this._expressions.is_property_access(call.expression)) {
					return false;
				}
				if (call.expression.name.text !== "restore_failure") {
					return false;
				}
				return call.arguments.some((argument) => this._error_aliases.references(argument));
			},
			() => false,
		);
	}

	/** Responsibilities: _catch recovery classification_. **/
	private handles_catch_branch(statement: ts.Statement): boolean {
		if (this._control.is_if_statement(statement)) {
			return this.condition_preserves_error(statement);
		}
		if (this._control.is_expression_statement(statement)) {
			return this.delegates_recovery(statement);
		}
		return false;
	}

	/** Responsibilities: _catch condition preservation_. **/
	private condition_preserves_error(conditional: ts.IfStatement): boolean {
		const condition = conditional.expression;
		if (this._wrappers.is_prefix_unary(condition)) {
			if (condition.operator === ts.SyntaxKind.ExclamationToken) {
				return this.guard_preserves_error({
					branch: { conditional, preserve_when_true: true },
					condition: condition.operand,
				});
			}
		}
		return this.guard_preserves_error({
			branch: { conditional, preserve_when_true: false },
			condition,
		});
	}

	/** Responsibilities: _final catch classification_. **/
	private reports_final_catch(statement: ts.Statement): boolean {
		if (!this._control.is_if_statement(statement)) {
			return true;
		}
		return !this.condition_preserves_error(statement);
	}

	/** Responsibilities: _catch recovery analysis initialization_. **/
	public constructor(
		clause: ts.CatchClause,
		error_aliases: CatchErrorAliasesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._statements = clause.block.statements;
		this._error_aliases = error_aliases;
		this._error_preservation = new TypeScriptCatchErrorPreservation(clause, ast_adapters);
		this._expressions = ast_adapters.expressions.shape;
		this._wrappers = ast_adapters.expressions.wrappers;
		this._construction = ast_adapters.typescript.expression_construction;
		this._control = ast_adapters.statements.control;
	}

	/** Responsibilities: _catch handler classification_. **/
	public handles_catch_handler(): boolean {
		return this._statements.some((statement) => this.handles_catch_branch(statement));
	}

	/** Responsibilities: _bound error classification_. **/
	public reports_bound_catch(): boolean {
		const final_statement = this._statements.at(-1);
		if (final_statement === undefined) {
			return false;
		}
		if (this._error_preservation.preserves_statement(final_statement)) {
			return false;
		}
		return this.reports_final_catch(final_statement);
	}
}
