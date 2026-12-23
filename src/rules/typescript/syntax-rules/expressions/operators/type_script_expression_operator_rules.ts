import { RULE_IDS } from "src/linting/constants";
import { INSTANCEOF } from "src/parser/internals/constants";
import type { TypeScriptConditionExpressionContract } from "src/parser/internals/protocols";
import type {
	MembershipAliasScopeCollectorContract,
	TypeScriptCallableOperatorAnalysisContract,
	TypeScriptExpressionOperatorRulesOptions,
} from "src/rules/typescript/syntax-rules/expressions/operators/types";
import type { MembershipAliasCandidateContract } from "src/rules/typescript/syntax-rules/expressions/operators/types";
import type { TypeScriptStructuralDowncastContract } from "src/rules/typescript/syntax-rules/expressions/protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { CallableRuleAppender } from "src/types";
import type { TypeScriptExpressionRuleContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _membership operator rules_, _protocol downcast rules_. **/
export class TypeScriptExpressionOperatorRules implements TypeScriptExpressionRuleContract {
	private readonly _alias_scope_collector: MembershipAliasScopeCollectorContract;
	private readonly _membership_candidates: MembershipAliasCandidateContract;
	private readonly _condition_expression: TypeScriptConditionExpressionContract;
	private readonly _callable_analysis: TypeScriptCallableOperatorAnalysisContract;
	private readonly _protocol_downcast: TypeScriptStructuralDowncastContract;
	private readonly _membership_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _enclosing callable alias collection_. **/
	private append_callable_aliases(current: ts.Node, callable_source: ts.SourceFile, names: Set<string>): void {
		this._typescript.callable_declaration.function_like(current).visit(
			(callable) => this.append_aliases(callable, callable_source, names),
			() => undefined,
		);
	}

	/** Responsibilities: _scope membership alias collection_. **/
	private append_aliases(scope: ts.Node, alias_source: ts.SourceFile, names: Set<string>): void {
		for (const name of this._alias_scope_collector.collect_scope(scope, alias_source)) {
			names.add(name);
		}
	}

	/** Responsibilities: _membership alias lookup_. **/
	private aliases(membership_node: ts.Node): ReadonlySet<string> {
		const names = new Set<string>();
		const membership_source = membership_node.getSourceFile();
		let current = membership_node;
		let is_source_file = false;
		while (!is_source_file) {
			is_source_file = this._typescript.syntax.source_file(current).visit(
				() => true,
				() => false,
			);
			if (is_source_file) {
				break;
			}
			this.append_callable_aliases(current, membership_source, names);
			current = current.parent;
		}
		this.append_aliases(current, membership_source, names);
		return names;
	}

	/** Responsibilities: _conditional membership classification_. **/
	private condition_in_operator(
		candidate_expression: ts.Expression,
		condition_node: ts.Node,
		membership_source: ts.SourceFile,
	): boolean {
		return this._typescript.expression_construction.binary_expression(candidate_expression).visit(
			(binary_expression) => this._membership_candidates.invalid(binary_expression, membership_source),
			() =>
				this._typescript.syntax.identifier(candidate_expression).visit(
					(identifier) => this.aliases(condition_node).has(identifier.text),
					() => false,
				),
		);
	}

	/** Responsibilities: _membership operator detection_. **/
	private in_operator(condition_node: ts.Node, candidate_source: ts.SourceFile): boolean {
		return this._typescript.statement.if_statement(condition_node).visit(
			(if_statement) => {
				const expression = this._condition_expression.unwrap(if_statement.expression);
				return this.condition_in_operator(expression, condition_node, candidate_source);
			},
			() =>
				this._typescript.expression_construction.binary_expression(condition_node).visit(
					(binary_expression) => {
						const expression = this._condition_expression.unwrap(binary_expression);
						return this.condition_in_operator(expression, condition_node, candidate_source);
					},
					() =>
						this._typescript.syntax.identifier(condition_node).visit(
							(identifier) => this.aliases(condition_node).has(identifier.text),
							() => false,
						),
				),
		);
	}

	/** Responsibilities: _membership alias eligibility_. **/
	private has_membership_alias(membership_candidate: ts.Node): boolean {
		if (!this._membership_kinds.has(membership_candidate.kind)) {
			return false;
		}
		const is_supported_candidate = this._typescript.statement.if_statement(membership_candidate).visit(
			() => true,
			() =>
				this._typescript.expression_construction.binary_expression(membership_candidate).visit(
					() => true,
					() => false,
				),
		);
		if (!is_supported_candidate) {
			return false;
		}
		return this.in_operator(membership_candidate, membership_candidate.getSourceFile());
	}

	/** Responsibilities: _callable feature publication_. **/
	private append_callable_feature(
		feature_candidate: ts.Node,
		feature_rule_appender: CallableRuleAppender,
		feature_stage_timer: LintStageTimerContract,
	): void {
		feature_stage_timer.measure(`rule.${RULE_IDS.callable_feature_detection}`, () => {
			if (this._callable_analysis.callable_feature(feature_candidate)) {
				feature_rule_appender(feature_candidate, RULE_IDS.callable_feature_detection);
			}
		});
	}

	/** Responsibilities: _membership alias publication_. **/
	private append_membership_alias(
		membership_candidate: ts.Node,
		membership_rule_appender: CallableRuleAppender,
		membership_stage_timer: LintStageTimerContract,
	): void {
		membership_stage_timer.measure(`rule.${RULE_IDS.typescript_in_operator}`, () => {
			if (this.has_membership_alias(membership_candidate)) {
				membership_rule_appender(membership_candidate, RULE_IDS.typescript_in_operator);
			}
		});
	}

	/** Responsibilities: _constructor identity publication_. **/
	private append_constructor_rule(
		comparison_candidate: ts.Node,
		constructor_rule_appender: CallableRuleAppender,
	): void {
		this._typescript.expression_construction.binary_expression(comparison_candidate).visit(
			(binary_expression) => {
				if (this._callable_analysis.constructor_identity_comparison(binary_expression)) {
					constructor_rule_appender(binary_expression, INSTANCEOF);
				}
			},
			() => undefined,
		);
	}

	/** Responsibilities: _prototype check publication_. **/
	private append_prototype_rule(prototype_candidate: ts.Node, prototype_rule_appender: CallableRuleAppender): void {
		this._typescript.expression_construction.call_expression(prototype_candidate).visit(
			(call_expression) => {
				if (this._callable_analysis.prototype_check(call_expression)) {
					prototype_rule_appender(call_expression, INSTANCEOF);
				}
			},
			() => undefined,
		);
	}

	/** Responsibilities: _protocol downcast reporting_. **/
	private append_instanceof_rule(
		instanceof_candidate: ts.Node,
		instanceof_rule_appender: CallableRuleAppender,
		instanceof_stage_timer: LintStageTimerContract,
	): boolean {
		return instanceof_stage_timer.measure("rule.protocol-downcast-to-implementation.typescript", () => {
			return this._typescript.expression_construction.binary_expression(instanceof_candidate).visit(
				(binary_expression) => {
					if (binary_expression.operatorToken.kind !== ts.SyntaxKind.InstanceOfKeyword) {
						return false;
					}
					if (this._protocol_downcast.reports(binary_expression)) {
						instanceof_rule_appender(binary_expression, RULE_IDS.protocol_downcast_to_implementation);
						return true;
					}
					instanceof_rule_appender(binary_expression, INSTANCEOF);
					return true;
				},
				() => false,
			);
		});
	}

	/** Responsibilities: _operator rule dependencies_. **/
	public constructor(options: TypeScriptExpressionOperatorRulesOptions) {
		this._alias_scope_collector = options.alias_scope_collector;
		this._membership_candidates = options.membership_candidates;
		this._condition_expression = options.condition_expression;
		this._callable_analysis = options.callable_analysis;
		this._protocol_downcast = options.protocol_downcast;
		this._typescript = options.typescript;
		this._membership_kinds = new Set([
			ts.SyntaxKind.IfStatement,
			ts.SyntaxKind.WhileStatement,
			ts.SyntaxKind.DoStatement,
			ts.SyntaxKind.ForStatement,
			ts.SyntaxKind.BinaryExpression,
		]);
	}

	/** Responsibilities: _operator rule collection_. **/
	public append(
		candidate: ts.Node,
		rule_appender: CallableRuleAppender,
		rule_stage_timer: LintStageTimerContract,
	): void {
		this.append_callable_feature(candidate, rule_appender, rule_stage_timer);
		this.append_membership_alias(candidate, rule_appender, rule_stage_timer);
		if (this.append_instanceof_rule(candidate, rule_appender, rule_stage_timer)) {
			return;
		}
		this.append_constructor_rule(candidate, rule_appender);
		this.append_prototype_rule(candidate, rule_appender);
	}
}
