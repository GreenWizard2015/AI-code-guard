import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import type { RuleContextContract } from "src/linting/types";
import { SINGLE_ARRAY_STATE } from "src/parser/internals/constants";
import { TypeScriptBindingAliases } from "src/parser/type_script_binding_aliases";
import { TypeScriptCallAliases } from "src/rules/typescript/syntax-rules/callables/call-aliases/type_script_call_aliases";
import { TypeScriptArrayCallableDeclarations } from "src/rules/typescript/syntax-rules/types/array_state/type_script_array_callable_declarations";
import { TypeScriptArrayStateInspector } from "src/rules/typescript/syntax-rules/types/array_state/type_script_array_state_inspector";
import { TypeScriptNumericExpressionEvaluator } from "src/rules/typescript/syntax-rules/types/array_state/type_script_numeric_expression_evaluator";
import { TypeScriptZeroIndexGuard } from "src/rules/typescript/syntax-rules/types/array_state/type_script_zero_index_guard";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _zero-index state diagnostics_, _guard-aware array access classification_. **/
export class TypeScriptArrayStateRules implements ASTSourceRuleContract {
	private readonly _array_rule_id: string;
	private readonly _callable_declarations: TypeScriptArrayCallableDeclarations;
	private readonly _inspector: TypeScriptArrayStateInspector;
	private readonly _numeric_evaluator: TypeScriptNumericExpressionEvaluator;
	private readonly _zero_index_guard: TypeScriptZeroIndexGuard;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _zero-index guard classification_. **/
	private zero_index_guarded(guard_candidate: ts.Node): boolean {
		return this._typescript.statement.if_statement(guard_candidate).visit(
			 (statement) => {
				const name = this._zero_index_guard.guarded_name(statement.expression);
				if (name.length === 0) {
					return false;
				}
				return this._zero_index_guard.zero_assignment_precedes(statement, name);
			},
			 () => false,
		);
	}

	/** Responsibilities: _single-item call detection_. **/
	private single_item_call(access_candidate: ts.Node, source_file: ts.SourceFile): boolean {
		return this._typescript.expression_construction.call_expression(access_candidate).visit(
			(call) => this._inspector.single_item_method(call, source_file),
			() => false,
		);
	}

	/** Responsibilities: _array state composition_. **/
	public constructor(expression_names: ExpressionNamesContract, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._array_rule_id = SINGLE_ARRAY_STATE;
		this._typescript = ast_adapters.typescript;
		this._numeric_evaluator = new TypeScriptNumericExpressionEvaluator(this._typescript);
		this._zero_index_guard = new TypeScriptZeroIndexGuard(this._numeric_evaluator, this._typescript);
		const binding_aliases = new TypeScriptBindingAliases(expression_names);
		const call_aliases = new TypeScriptCallAliases(expression_names, binding_aliases, this._typescript);
		this._callable_declarations = new TypeScriptArrayCallableDeclarations(expression_names, ast_adapters);
		this._inspector = new TypeScriptArrayStateInspector(
			expression_names,
			call_aliases,
			this._callable_declarations,
			this._typescript,
		);
	}

	/** Responsibilities: _array access detection_. **/
	public array_access(access_candidate: ts.Node, source_file: ts.SourceFile): boolean {
		return this._typescript.expression_construction.element_access_expression(access_candidate).visit(
			 (element_access) => this._inspector.single_item_expression(element_access.expression, source_file),
			 () =>
				this._typescript.member_declaration.variable_declaration(access_candidate).visit(
					 (declaration) =>
						this._typescript.declaration_structure.array_binding_pattern(declaration.name).visit(
							 (pattern) => this._inspector.single_item_binding(pattern),
							 () => this.single_item_call(access_candidate, source_file),
						),
					 () => this.single_item_call(access_candidate, source_file),
				),
		);
	}

	/** Responsibilities: _aggregation single-item array-state diagnostics_. **/
	public append(rule_candidate: ts.Node, rule_context: RuleContextContract): void {
		if (this.array_access(rule_candidate, rule_context.state().source.source_file)) {
			rule_context.for_node(rule_candidate).append_rule(this._array_rule_id);
			return;
		}
		if (this.zero_index_guarded(rule_candidate)) {
			rule_context.for_node(rule_candidate).append_rule(this._array_rule_id);
		}
	}

	/** Responsibilities: _array verifier source activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _array verifier dispatch_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		this.append(request.node, request.context);
	}
}
