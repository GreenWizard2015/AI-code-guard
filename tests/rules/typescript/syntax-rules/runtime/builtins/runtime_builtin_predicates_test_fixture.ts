import type { RuntimeBuiltinPredicates } from "src/rules/typescript/syntax-rules/runtime/builtins/runtime_builtin_predicates";
import type { RuntimeBuiltinPredicatesOptions } from "src/rules/typescript/syntax-rules/runtime/builtins/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstControlStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _predicate options access_, _prototype mutation recognition_. **/
export class RuntimeBuiltinPredicatesTestFixture {
	private readonly _statement_control: TypeScriptAstControlStatementAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _predicate_options: RuntimeBuiltinPredicatesOptions;

	/** Responsibilities: _predicate fixture initialization_. **/
	public constructor(
		ast_adapters: TypeScriptAstAdapterDependencies,
		predicate_options: RuntimeBuiltinPredicatesOptions,
	) {
		this._statement_control = ast_adapters.statements.control;
		this._expression_shape = ast_adapters.expressions.shape;
		this._predicate_options = predicate_options;
	}

	/** Responsibilities: _predicate dependency access_. **/
	public predicate_options(): RuntimeBuiltinPredicatesOptions {
		return this._predicate_options;
	}

	/** Responsibilities: _prototype mutation recognition_. **/
	public recognizes(predicates: RuntimeBuiltinPredicates, source_text: string): boolean {
		const source_file = ts.createSourceFile("prototype.ts", source_text, ts.ScriptTarget.Latest, true);
		for (const statement of source_file.statements) {
			if (!this._statement_control.is_expression_statement(statement)) {
				continue;
			}
			if (!this._expression_shape.is_call_expression(statement.expression)) {
				continue;
			}
			if (predicates.prototype_assignment(statement.expression)) {
				return true;
			}
		}
		return false;
	}
}
