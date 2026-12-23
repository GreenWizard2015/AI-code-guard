import { RULE_IDS } from "src/linting/constants";
import type { RuleContextContract } from "src/linting/types";
import type { TypeScriptStaticExpressionScopeIndexContract } from "src/parser/analysis/protocols";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptStaticExpressionOperations } from "src/parser/type_script_static_expression_operations";
import { TypeScriptStaticExpressionValues } from "src/parser/type_script_static_expression_values";
import { ConsoleAliasIndex } from "src/rules/typescript/syntax-rules/runtime/builtins/console_alias_index";
import { ConsoleMock } from "src/rules/typescript/syntax-rules/runtime/builtins/console_mock";
import { RuntimePatching } from "src/rules/typescript/syntax-rules/runtime/runtime-patching/runtime_patching";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptExpressionAliasesContract,
	TypeScriptObjectAliasDeclarationIndexContract,
} from "src/typescript_runtime_protocols";
import type { TypeScriptTestNodeRulesContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _Jest assertion checks_, _console mock policy checks_. **/
export class TypeScriptTestNodeRules implements TypeScriptTestNodeRulesContract {
	private readonly _console_mock: ConsoleMock;
	private readonly _console_alias_index: ConsoleAliasIndex;
	private readonly _static_expression_values: StaticExpressionValuesContract;
	private readonly _runtime_patching: RuntimePatching;
	private readonly _expect_aliases: TypeScriptExpressionAliasesContract;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _callable_declarations: TypeScriptAstCallableDeclarationAdapterProtocol;

	/** Responsibilities: _unwrapping expect callee_. **/
	private unwrapped_expression(expect_callee: ts.Expression): ts.Expression {
		let current = expect_callee;
		while (true) {
			if (this._expression_wrappers.is_parenthesized_expression(current)) {
				current = current.expression;
				continue;
			}
			if (this._expression_wrappers.is_as_expression(current)) {
				current = current.expression;
				continue;
			}
			if (this._expression_wrappers.is_type_assertion(current)) {
				current = current.expression;
				continue;
			}
			return current;
		}
	}

	/** Responsibilities: _aggregation expectation diagnostics test_. **/
	private append_expect(call_candidate: ts.Node, assertion_context: RuleContextContract): void {
		assertion_context.state().analysis.stage_timer.measure(`rule.${RULE_IDS.assertion_outside_test}`, () => {
			if (!assertion_context.state().source.test_file) {
				return;
			}
			if (!this._expression_shape.is_call_expression(call_candidate)) {
				return;
			}
			if (this.inside_test_callback(call_candidate)) {
				return;
			}
			const expect_callee = this.unwrapped_expression(call_candidate.expression);
			if (this._expect_aliases.receiver({ expression: expect_callee, node: call_candidate })) {
				assertion_context.for_node(call_candidate).append_rule(RULE_IDS.assertion_outside_test);
			}
		});
	}

	/** Responsibilities: _classification node inside Jest_. **/
	private inside_test_callback(assertion_call: ts.Node): boolean {
		let current = assertion_call.parent;
		while (current !== undefined) {
			if (this._callable_declarations.is_function_like(current) && this.is_test_callback(current)) {
				return true;
			}
			current = current.parent;
		}
		return false;
	}

	/** Responsibilities: _classification node Jest callback_. **/
	private is_test_callback(callback_candidate: ts.Node): boolean {
		const parent = callback_candidate.parent;
		if (!this._expression_shape.is_call_expression(parent)) {
			return false;
		}
		let expression = parent.expression;
		if (this._expression_shape.is_call_expression(expression)) {
			expression = expression.expression;
		}
		if (!this.is_test_expression(expression)) {
			return false;
		}
		return parent.arguments.some((argument) => {
			const same_position = argument.pos === callback_candidate.pos && argument.end === callback_candidate.end;
			return same_position;
		});
	}

	/** Responsibilities: _classification expression Jest test_. **/
	private is_test_expression(test_callee: ts.Expression): boolean {
		if (this._expression_shape.is_identifier(test_callee)) {
			return test_callee.text === "test" || test_callee.text === "it";
		}
		if (!this._expression_shape.is_property_access(test_callee)) {
			return false;
		}
		if (!this._expression_shape.is_identifier(test_callee.expression)) {
			return false;
		}
		if (test_callee.expression.text !== "test" && test_callee.expression.text !== "it") {
			return false;
		}
		return test_callee.name.text === "each";
	}

	/** Responsibilities: _aggregation console-mock console-use diagnostics_. **/
	private append_console_rule(console_candidate: ts.Node, console_context: RuleContextContract): void {
		const stage_timer = console_context.state().analysis.stage_timer;
		if (
			stage_timer.measure(`rule.${RULE_IDS.typescript_console_mock_in_test}`, () =>
				this._console_mock.console_mock(console_candidate),
			)
		) {
			console_context.for_node(console_candidate).append_rule(RULE_IDS.typescript_console_mock_in_test);
			return;
		}
		if (
			stage_timer.measure(`rule.${RULE_IDS.typescript_console_in_test}`, () =>
				this._console_mock.console_usage(console_candidate),
			)
		) {
			console_context.for_node(console_candidate).append_rule(RULE_IDS.typescript_console_in_test);
		}
	}

	/** Responsibilities: _test runtime patch diagnostics_. **/
	private append_patch_rule(candidate: ts.Node, context: RuleContextContract): void {
		const state = context.state();
		state.analysis.stage_timer.measure("rule.runtime-patching.typescript", () => {
			let is_patch: boolean;
			if (state.source.test_file) {
				is_patch = this._runtime_patching.patch_test_node(
					candidate,
					state.analysis.module_resolver,
					state.analysis.source_resolver,
				);
			} else {
				is_patch = this._runtime_patching.patch_node(candidate);
			}
			if (is_patch) {
				context.for_node(candidate).append_rule(RULE_IDS.runtime_patching);
			}
		});
	}

	/** Responsibilities: _reporting AST node Jest_. **/
	/** Responsibilities: _field initialization_. **/
	public constructor(
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_names: ExpressionNamesContract,
		scope_index: TypeScriptStaticExpressionScopeIndexContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		const static_expression_aliases = new TypeScriptExpressionAliases(
			"",
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		this._static_expression_values = new TypeScriptStaticExpressionValues(
			new TypeScriptStaticExpressionOperations(expression_names, ast_adapters.expressions),
			scope_index,
			expression_names,
			static_expression_aliases,
			declaration_index,
		);
		this._console_alias_index = new ConsoleAliasIndex(
			declaration_index,
			this._static_expression_values,
			expression_names,
			ast_adapters,
		);
		this._console_mock = new ConsoleMock(
			this._console_alias_index,
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		this._runtime_patching = new RuntimePatching(declaration_index, expression_names, ast_adapters);
		this._expect_aliases = new TypeScriptExpressionAliases(
			"expect",
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		this._expression_wrappers = ast_adapters.expressions.wrappers;
		this._expression_shape = ast_adapters.expressions.shape;
		this._callable_declarations = ast_adapters.declarations.callables;
	}
	/** Responsibilities: _public operation_. **/
	public test_node(candidate_node: ts.Node): boolean {
		if (this._expression_shape.is_call_expression(candidate_node)) {
			return true;
		}
		if (this._expression_shape.is_binary_expression(candidate_node)) {
			return true;
		}
		if (this._callable_declarations.is_class_declaration(candidate_node)) {
			return true;
		}
		return this._callable_declarations.is_class_expression(candidate_node);
	}

	/** Responsibilities: _aggregation test-specific rules applicable_. **/
	public append_rules(test_candidate: ts.Node, rule_context: RuleContextContract): void {
		this.append_patch_rule(test_candidate, rule_context);
		this.append_expect(test_candidate, rule_context);
		if (rule_context.state().source.test_file) {
			this.append_console_rule(test_candidate, rule_context);
		}
	}
}
