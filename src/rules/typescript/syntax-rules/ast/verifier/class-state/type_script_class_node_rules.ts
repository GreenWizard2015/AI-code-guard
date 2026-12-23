import type { ValueRulesContract } from "src/analysis_protocols";
import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { RULE_IDS } from "src/linting/constants";
import type { RuleContextContract } from "src/linting/types";
import type { TemporaryResultAccessAdapterProtocol } from "src/parser/analysis/protocols";
import { TypeScriptClassDeclarationRuleAnalyzer } from "src/rules/typescript/syntax-rules/ast/verifier/class-state/class-analysis/type_script_class_declaration_rule_analyzer";
import type { ClassNodeRulesOptions } from "src/rules/typescript/syntax-rules/ast/verifier/class-state/types";
import type { FieldWriteTargetContract } from "src/runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type { TypeScriptClassDeclarationPredicatesContract } from "src/typescript_runtime_protocols";
import type { TypeScriptBuiltinMutationContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _TypeScript declaration rules_, _class field rules_. **/
export class TypeScriptClassNodeRules implements ASTSourceRuleContract {
	private readonly _declaration_predicates: TypeScriptClassDeclarationPredicatesContract;
	private readonly _temporary_access: TemporaryResultAccessAdapterProtocol;
	private readonly _prototype_predicates: TypeScriptBuiltinMutationContract;
	private readonly _field_write_targets: FieldWriteTargetContract;
	private readonly _value_rules: ValueRulesContract;
	private readonly _rule_ids: typeof RULE_IDS;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _call-site rule ownership_. **/
	private append_call_rules(call_expression: ts.Node, call_context: RuleContextContract): void {
		const stage_timer = call_context.state().analysis.stage_timer;
		if (
			stage_timer.measure(`rule.${this._rule_ids.typescript_prototype_assignment}`, () =>
				this._prototype_predicates.prototype_assignment(call_expression),
			)
		) {
			call_context.for_node(call_expression).append_rule(this._rule_ids.typescript_prototype_assignment);
		}
		if (
			stage_timer.measure(`rule.${this._rule_ids.temporary_result_access}`, () =>
				this._temporary_access.temporary_result_access(call_expression),
			)
		) {
			call_context.for_node(call_expression).append_rule(this._rule_ids.temporary_result_access);
		}
		if (
			stage_timer.measure(`rule.${this._rule_ids.dynamic_type}`, () => this._value_rules.dynamic_class(call_expression))
		) {
			call_context.for_node(call_expression).append_rule(this._rule_ids.dynamic_type);
		}
	}

	/** Responsibilities: _prototype class rules_. **/
	private append_prototype_rules(prototype_candidate: ts.Node, prototype_context: RuleContextContract): void {
		prototype_context.state().analysis.stage_timer.measure("rule.object-field-write.typescript", () => {
			if (this._field_write_targets.field_write_violation(prototype_candidate)) {
				prototype_context.for_node(prototype_candidate).append_rule(this._rule_ids.object_field_write);
			}
		});
		if (
			prototype_context
				.state()
				.analysis.stage_timer.measure(`rule.${this._rule_ids.typescript_prototype_assignment}`, () =>
					this._prototype_predicates.prototype_assignment(prototype_candidate),
				)
		) {
			prototype_context.for_node(prototype_candidate).append_rule(this._rule_ids.typescript_prototype_assignment);
		}
	}

	/** Responsibilities: _class analyzer rule ids_. **/
	private analyzer_rule_ids(request: TypeScriptNodeVerificationRequest): string[] {
		const declaration_rules = new TypeScriptClassDeclarationRuleAnalyzer({
			node: request.node,
			context: request.context,
			declaration_predicates: this._declaration_predicates,
			temporary_access: this._temporary_access,
			prototype_predicates: this._prototype_predicates,
			ast_adapters: this._ast_adapters,
		});
		const rule_ids: string[] = [];
		declaration_rules.shape_rule_ids(rule_ids);
		declaration_rules.state_rule_ids(rule_ids);
		declaration_rules.field_rule_ids(rule_ids);
		return rule_ids;
	}

	/** Responsibilities: _declaration class rules_. **/
	private append_declaration_rules(declaration_node: ts.Node, declaration_context: RuleContextContract): void {
		const rule_ids = this.analyzer_rule_ids({ node: declaration_node, context: declaration_context });
		if (
			declaration_context
				.state()
				.analysis.stage_timer.measure(`rule.${this._rule_ids.dynamic_type}`, () =>
					this._value_rules.dynamic_class(declaration_node),
				)
		) {
			rule_ids.push(this._rule_ids.dynamic_type);
		}
		for (const rule_id of rule_ids) {
			declaration_context.for_node(declaration_node).append_rule(rule_id);
		}
	}

	/** Responsibilities: _class rule dependency initialization_. **/
	public constructor(options: ClassNodeRulesOptions) {
		this._rule_ids = RULE_IDS;
		this._declaration_predicates = options.declaration_predicates;
		this._temporary_access = options.temporary_access;
		this._prototype_predicates = options.prototype_predicates;
		this._field_write_targets = options.field_write_targets;
		this._value_rules = options.value_rules;
		this._ast_adapters = options.ast_adapters;
	}

	/** Responsibilities: _class node rules_. **/
	public append(node: ts.Node, context: RuleContextContract): void {
		switch (node.kind) {
			case ts.SyntaxKind.CallExpression: {
				this.append_call_rules(node, context);
				return;
			}
			case ts.SyntaxKind.BinaryExpression:
			case ts.SyntaxKind.PrefixUnaryExpression:
			case ts.SyntaxKind.PostfixUnaryExpression:
			case ts.SyntaxKind.ForInStatement:
			case ts.SyntaxKind.ForOfStatement: {
				this.append_prototype_rules(node, context);
				return;
			}
			default:
				break;
		}
		this.append_declaration_rules(node, context);
	}

	/** Responsibilities: _class verifier source activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _class verifier dispatch_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		this.append(request.node, request.context);
	}
}
