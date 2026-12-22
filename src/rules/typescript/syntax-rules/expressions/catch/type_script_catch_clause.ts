import { TypeScriptCatchErrorAliases } from "src/rules/typescript/syntax-rules/expressions/catch/type_script_catch_error_aliases";
import { TypeScriptCatchRecoveryAnalysis } from "src/rules/typescript/syntax-rules/expressions/catch/type_script_catch_recovery_analysis";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _caught error binding_, _broad catch classification_. **/
export class TypeScriptCatchClause {
	private readonly _clause: ts.CatchClause;
	private readonly _error_aliases: TypeScriptCatchErrorAliases;
	private readonly _recovery: TypeScriptCatchRecoveryAnalysis;
	private readonly _expressions: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _catch clause initialization_. **/
	public constructor(clause: ts.CatchClause, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._clause = clause;
		this._error_aliases = new TypeScriptCatchErrorAliases(clause, ast_adapters);
		this._recovery = new TypeScriptCatchRecoveryAnalysis(clause, this._error_aliases, ast_adapters);
		this._expressions = ast_adapters.expressions.shape;
	}

	/** Responsibilities: _named error binding_. **/
	public error_binding_named(): boolean {
		const variable = this._clause.variableDeclaration;
		if (variable === undefined) {
			return false;
		}
		return this._expressions.is_identifier(variable.name);
	}

	/** Responsibilities: _broad catch diagnosis_. **/
	public reports_broad_catch(): boolean {
		if (!this.error_binding_named()) {
			return true;
		}
		if (this._error_aliases.used_in_handler()) {
			return false;
		}
		if (this._recovery.handles_catch_handler()) {
			return false;
		}
		return this._recovery.reports_bound_catch();
	}
}
