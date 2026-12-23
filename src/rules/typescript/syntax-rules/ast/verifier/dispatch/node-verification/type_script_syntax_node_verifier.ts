import type { UnnecessaryUndefinedCheckContract } from "src/analysis_protocols";
import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { RULE_IDS } from "src/linting/constants";
import type { RuleContextContract } from "src/linting/types";
import type { RuleContract } from "src/reporting_protocols";
import type { TypeScriptSyntaxNodeVerifierOptions } from "src/rules/typescript/syntax-rules/ast/types";
import { TypeScriptSyntaxNodeGuard } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/type_script_syntax_node_guard";
import type { TypeScriptApiAliasesAdapterProtocol } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/types";
import type {
	RuleContextNodeRequest,
	SemanticDiagnosticRequest,
	TestNodeRuleRequest,
	UndefinedCheckConstructionRequest,
	UndefinedDiagnosticRequest,
} from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/types";
import { UnnecessaryUndefinedCheck } from "src/rules/typescript/syntax-rules/runtime/unnecessary_undefined_check";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { CallableRuleAppender } from "src/types";
import type { TypeScriptCallExpressionInspectorContract } from "src/typescript_analysis_protocols";
import type { TypeScriptNodeRuntimeRulesData } from "src/typescript_analysis_protocols";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import ts from "typescript";

/** Responsibilities: _syntax node classification_, _syntax diagnostic reporting_. **/
export class TypeScriptSyntaxNodeVerifier implements ASTSourceRuleContract {
	private readonly _runtime_rules: TypeScriptNodeRuntimeRulesData;
	private readonly _type_guard_rule: RuleContract;
	private readonly _bind_rule: RuleContract;
	private readonly _call_expression_inspector: TypeScriptCallExpressionInspectorContract;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _undefined_checks: WeakMap<RuleContextContract, UnnecessaryUndefinedCheckContract>;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _typescript_adapters: TypeScriptModuleAdapterDependencies;
	private readonly _node_guard: TypeScriptSyntaxNodeGuard;

	/** Responsibilities: _undefined-check collaborator creation_. **/
	private create_undefined_check(request: UndefinedCheckConstructionRequest): UnnecessaryUndefinedCheckContract {
		const context = request.source_context;
		const state = context.state();
		const append_rule: CallableRuleAppender = (checked_node, rule_id): void => {
			context.for_node(checked_node).append_rule(rule_id);
		};
		return new UnnecessaryUndefinedCheck({
			source_file: state.source.source_file,
			append_rule,
			source_resolver: state.analysis.source_resolver,
			module_exports: state.analysis.module_resolver,
			source_index: state.analysis.source_index,
			expression_names: this._expression_names,
			ast_adapters: {
				module_bindings: this._ast_adapters.module_analysis.module_bindings,
				expressions: this._ast_adapters.expressions,
				type_nodes: this._ast_adapters.module_analysis.type_nodes,
			},
		});
	}

	/** Responsibilities: _namespace construction diagnostics_. **/
	private append_namespace_diagnostic(request: RuleContextNodeRequest<ts.NewExpression>): void {
		const { node, context } = request;
		const stage_timer = context.state().analysis.stage_timer;
		stage_timer.measure("rule.typescript-module-namespace-dependency", () => {
			const imports = this._runtime_rules.platform_api.module_namespace_imports();
			if (imports.dependency(node)) {
				context.for_node(node).append_rule(RULE_IDS.module_namespace_dependency);
			}
		});
	}

	/** Responsibilities: _bind call diagnostics_. **/
	private append_bind_diagnostic(request: RuleContextNodeRequest<ts.CallExpression>): void {
		const { node, context } = request;
		const stage_timer = context.state().analysis.stage_timer;
		stage_timer.measure(`rule.${RULE_IDS.typescript_bind}`, () => {
			if (this._call_expression_inspector.bind_call(node)) {
				context.for_node(node).append_diagnostic_rule(this._bind_rule);
			}
		});
	}

	/** Responsibilities: _runtime syntax diagnostics_. **/
	private append_semantic_diagnostics(request: SemanticDiagnosticRequest): void {
		const node = request.semantic_node;
		const context = request.semantic_context;
		const stage_timer = context.state().analysis.stage_timer;
		this._typescript_adapters.expression_construction.new_expression(node).visit(
			(new_expression) => this.append_namespace_diagnostic({ node: new_expression, context }),
			() => undefined,
		);
		this._typescript_adapters.expression_construction.call_expression(node).visit(
			(call_expression) => this.append_bind_diagnostic({ node: call_expression, context }),
			() => undefined,
		);
		this.append_type_guard({ node, context }, stage_timer);
	}

	/** Responsibilities: _type guard diagnostics_. **/
	private append_type_guard(request: RuleContextNodeRequest<ts.Node>, stage_timer: LintStageTimerContract): void {
		const { node, context } = request;
		if (!this._node_guard.candidate(node)) {
			return;
		}
		stage_timer.measure(`rule.${RULE_IDS.typescript_type_guard}`, () => {
			if (this._node_guard.matches(node)) {
				context.for_node(node).append_diagnostic_rule(this._type_guard_rule);
			}
		});
	}

	/** Responsibilities: _undefined-check diagnostic collection_. **/
	private append_undefined_check(request: UndefinedDiagnosticRequest): void {
		const { undefined_node: node, undefined_context: context } = request;
		switch (node.kind) {
			case ts.SyntaxKind.SourceFile:
			case ts.SyntaxKind.BinaryExpression:
			case ts.SyntaxKind.PropertyAccessExpression:
			case ts.SyntaxKind.ElementAccessExpression:
				break;
			default:
				return;
		}
		context.state().analysis.stage_timer.measure(`rule.${RULE_IDS.unnecessary_undefined_check}`, () => {
			const cached = this._undefined_checks.get(context);
			if (cached !== undefined) {
				cached.append(node);
				return;
			}
			const checker = this.create_undefined_check({ source_context: context });
			this._undefined_checks.set(context, checker);
			checker.append(node);
		});
	}

	/** Responsibilities: _test node rule dispatch_. **/
	private append_test_rules(request: TestNodeRuleRequest): boolean {
		const { test_node: node, test_context: context } = request;
		if (node.kind === ts.SyntaxKind.BinaryExpression) {
			this._runtime_rules.test_node_rules.append_rules(node, context);
			return true;
		}
		if (node.kind === ts.SyntaxKind.CallExpression) {
			this._runtime_rules.test_node_rules.append_rules(node, context);
			return false;
		}
		return false;
	}

	/** Responsibilities: _syntax verifier initialization_. **/
	public constructor(options: TypeScriptSyntaxNodeVerifierOptions, api_aliases: TypeScriptApiAliasesAdapterProtocol) {
		this._runtime_rules = options.runtime_rules;
		this._type_guard_rule = options.type_guard_rule;
		this._bind_rule = options.bind_rule;
		this._call_expression_inspector = options.call_expression_inspector;
		this._expression_names = options.expression_names;
		this._ast_adapters = options.ast_adapters;
		this._typescript_adapters = options.ast_adapters.typescript;
		this._node_guard = new TypeScriptSyntaxNodeGuard(options.ast_adapters, api_aliases);
		this._undefined_checks = new WeakMap();
	}

	/** Responsibilities: _syntax rule evaluation_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		const { node, context } = request;
		this.append_undefined_check({ undefined_node: node, undefined_context: context });
		if (this.append_test_rules({ test_node: node, test_context: context })) {
			return;
		}
		this.append_semantic_diagnostics({ semantic_node: node, semantic_context: context });
	}

	/** Responsibilities: _source applicability_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}
}
