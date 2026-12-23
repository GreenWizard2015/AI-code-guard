import type { ValueRulesContract } from "src/analysis_protocols";
import { ValueRules } from "src/linting/value_rules";
import { BROAD_CATCH, TYPEOF, TYPE_ASSERTION } from "src/parser/internals/constants";
import { TypeScriptCatchClause } from "src/rules/typescript/syntax-rules/expressions/catch/type_script_catch_clause";
import { TypeScriptJsonParseCatchBoundary } from "src/rules/typescript/syntax-rules/expressions/catch/type_script_json_parse_catch_boundary";
import { TypeScriptVmExecutionCatchBoundary } from "src/rules/typescript/syntax-rules/expressions/catch/type_script_vm_execution_catch_boundary";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { CallableRuleAppender } from "src/types";
import type { TypeScriptVariableDeclarationIndexContract } from "src/typescript_analysis_protocols";
import type { TypeScriptExpressionRuleContract } from "src/typescript_runtime_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _catch policy_, _value expression policies_. **/
export class TypeScriptExpressionTerminalRules implements TypeScriptExpressionRuleContract {
	private readonly _value_rules: ValueRulesContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _JSON failure boundary classification_. **/
	private is_json_boundary(json_clause: ts.CatchClause): boolean {
		const boundary = new TypeScriptJsonParseCatchBoundary(json_clause, this._typescript);
		if (!boundary.parse_operation()) {
			return false;
		}
		return boundary.failure_result();
	}

	/** Responsibilities: _VM failure boundary classification_. **/
	private is_vm_boundary(vm_clause: ts.CatchClause): boolean {
		const boundary = new TypeScriptVmExecutionCatchBoundary(vm_clause, this._ast_adapters);
		if (!boundary.imports_vm_runtime() || !boundary.vm_call()) {
			return false;
		}
		if (boundary.stores_failure()) {
			return true;
		}
		return boundary.returns_failure();
	}

	/** Responsibilities: _broad catch diagnostics_. **/
	private append_catch_clause(catch_clause: ts.CatchClause, append_violation: CallableRuleAppender): void {
		if (this.is_json_boundary(catch_clause)) {
			return;
		}
		if (this.is_vm_boundary(catch_clause)) {
			return;
		}
		const catch_policy = new TypeScriptCatchClause(catch_clause, this._ast_adapters);
		if (catch_policy.reports_broad_catch()) {
			append_violation(catch_clause, BROAD_CATCH);
		}
	}

	/** Responsibilities: _as assertion diagnostics_. **/
	private append_as_assertion(as_expression: ts.Node, append_as_violation: CallableRuleAppender): void {
		this._typescript.expression_construction.as_expression(as_expression).visit(
			(expression) => {
				if (expression.type.getText(expression.getSourceFile()) !== "const") {
					append_as_violation(expression, TYPE_ASSERTION);
				}
			},
			() => undefined,
		);
	}

	/** Responsibilities: _value expression diagnostics_. **/
	private append_value_rules(value_expression: ts.Node, append_value_violation: CallableRuleAppender): void {
		this._typescript.expression_shape.type_of_expression(value_expression).visit(
			(expression) => {
				if (this._value_rules.repeated_typeof(expression)) {
					append_value_violation(expression, TYPEOF);
				}
			},
			() => undefined,
		);
		this._typescript.expression_shape.type_assertion_expression(value_expression).visit(
			(expression) => append_value_violation(expression, TYPE_ASSERTION),
			() =>
				this._typescript.expression_shape.non_null_expression(value_expression).visit(
					(expression) => append_value_violation(expression, TYPE_ASSERTION),
					() => undefined,
				),
		);
		this.append_as_assertion(value_expression, append_value_violation);
	}

	/** Responsibilities: _terminal expression dependency initialization_. **/
	public constructor(
		variable_declaration_index: TypeScriptVariableDeclarationIndexContract,
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_names: ExpressionNamesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._ast_adapters = ast_adapters;
		this._typescript = ast_adapters.typescript;
		this._value_rules = new ValueRules(variable_declaration_index, declaration_index, expression_names, ast_adapters);
	}

	/** Responsibilities: _terminal expression rule collection_. **/
	public append(
		expression_node: ts.Node,
		append_rule: CallableRuleAppender,
		stage_timer: LintStageTimerContract,
	): void {
		stage_timer.measure("typescript-expression.terminal-rules", () => {
			const is_catch_clause = this._typescript.statement.catch_clause(expression_node).visit(
				(clause) => {
					this.append_catch_clause(clause, append_rule);
					return true;
				},
				() => false,
			);
			if (is_catch_clause) {
				return;
			}
			this.append_value_rules(expression_node, append_rule);
		});
	}
}
