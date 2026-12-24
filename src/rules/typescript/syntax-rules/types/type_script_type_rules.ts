import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { RULE_IDS } from "src/linting/constants";
import type { RuleContextContract, RuleNodeDiagnosticContextContract } from "src/linting/types";
import { TypeScriptConditionalRules } from "src/rules/typescript/syntax-rules/expressions/type_script_conditional_rules";
import { CompositeStateTypeRules } from "src/rules/typescript/syntax-rules/types/composite_state_type_rules";
import { NullableTypeRules } from "src/rules/typescript/syntax-rules/types/nullable_type_rules";
import { RestUnionRule } from "src/rules/typescript/syntax-rules/types/rest_union/rest_union_rule";
import { TypeScriptTypeShapeRules } from "src/rules/typescript/syntax-rules/types/shapes/type_script_type_shape_rules";
import { TypeScriptStructuralRules } from "src/rules/typescript/syntax-rules/types/structural/type_script_structural_rules";
import { TypeScriptBoundaryRuleAppender } from "src/rules/typescript/syntax-rules/types/type_script_boundary_rule_appender";
import type { TypeScriptTypeRulesOptions } from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { CallableRuleAppender } from "src/types";
import type { TypeScriptBoundaryRuleAppenderContract } from "src/typescript_analysis_protocols";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import ts from "typescript";

/** Responsibilities: _type syntax rules_, _conditional rule dispatch_, _type boundary rules_. **/
export class TypeScriptTypeRules implements ASTSourceRuleContract {
	private readonly _boundary_rules: TypeScriptBoundaryRuleAppenderContract;
	private readonly _expression_structure: TypeScriptStructuralRules;
	private readonly _conditional_rules: TypeScriptConditionalRules;
	private readonly _type_shape_rules: TypeScriptTypeShapeRules;
	private readonly _rest_union_rule: RestUnionRule;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _bare alias rules_. **/
	private append_alias(
		type_alias: ts.TypeAliasDeclaration,
		diagnostic_context: RuleNodeDiagnosticContextContract,
	): void {
		if (this.bare_alias(type_alias)) {
			diagnostic_context.append_rule(RULE_IDS.typescript_bare_type_alias);
		}
	}

	/** Responsibilities: _access conditional application_. **/
	private append_access_conditionals(access_node: ts.Node, access_context: RuleContextContract): boolean {
		const source_file = access_context.state().source.source_file;
		const append_rule: CallableRuleAppender = (candidate, rule_id): void => {
			access_context.for_node(candidate).append_rule(rule_id);
		};
		return this._typescript.expression_shape.property_access_expression(access_node).visit(
			(property_access) => {
				this._conditional_rules.append(property_access, source_file, append_rule);
				return true;
			},
			() =>
				this._typescript.expression_construction.element_access_expression(access_node).visit(
					(element_access) => {
						this._conditional_rules.append(element_access, source_file, append_rule);
						return true;
					},
					() => false,
				),
		);
	}

	/** Responsibilities: _type alias rule timing_. **/
	private verify_type_alias(node: ts.Node, alias_context: RuleContextContract): void {
		if (node.kind !== ts.SyntaxKind.TypeAliasDeclaration) {
			return;
		}
		alias_context.state().analysis.stage_timer.measure(`rule.${RULE_IDS.typescript_bare_type_alias}`, () => {
			this._typescript.member_declaration.type_alias_declaration(node).visit(
				(declaration) => this.append_alias(declaration, alias_context.for_node(declaration)),
				() => undefined,
			);
		});
	}

	/** Responsibilities: _bare alias recognition_. **/
	private bare_alias(statement: ts.TypeAliasDeclaration): boolean {
		return this._typescript.type_syntax.type_reference_node(statement.type).visit(
			(type_reference) => {
				if (type_reference.typeArguments !== undefined) {
					return false;
				}
				return this._typescript.syntax.identifier(type_reference.typeName).visit(
					(identifier) => {
						if (statement.typeParameters === undefined) {
							return true;
						}
						return !statement.typeParameters.some((parameter) => parameter.name.text === identifier.text);
					},
					() =>
						this._typescript.syntax.qualified_name(type_reference.typeName).visit(
							() => true,
							() => false,
						),
				);
			},
			() => false,
		);
	}

	/** Responsibilities: _conditional syntax matching_. **/
	private matches_conditional_expression(expression_node: ts.Node): boolean {
		if (expression_node.kind === ts.SyntaxKind.BinaryExpression) {
			return this._typescript.expression_construction.binary_expression(expression_node).visit(
				() => true,
				() => false,
			);
		}
		if (expression_node.kind === ts.SyntaxKind.ConditionalExpression) {
			return this._typescript.expression_construction.conditional_expression(expression_node).visit(
				() => true,
				() => false,
			);
		}
		if (expression_node.kind === ts.SyntaxKind.CallExpression) {
			return this._typescript.expression_construction.call_expression(expression_node).visit(
				() => true,
				() => false,
			);
		}
		return false;
	}

	/** Responsibilities: _conditional expression rule application_. **/
	private verify_conditional_expression(expression_node: ts.Node, expression_context: RuleContextContract): void {
		if (!this.matches_conditional_expression(expression_node)) {
			return;
		}
		const state = expression_context.state();
		const append_rule: CallableRuleAppender = (candidate, rule_id): void => {
			expression_context.for_node(candidate).append_rule(rule_id);
		};
		this._conditional_rules.append(expression_node, state.source.source_file, append_rule);
	}

	/** Responsibilities: _type rule dependencies_. **/
	public constructor(options: TypeScriptTypeRulesOptions) {
		this._typescript = options.ast_adapters.typescript;
		const nullable_type_rules = new NullableTypeRules(
			new Set([
				ts.SyntaxKind.NullKeyword,
				ts.SyntaxKind.UndefinedKeyword,
				ts.SyntaxKind.VoidKeyword,
				ts.SyntaxKind.NeverKeyword,
				ts.SyntaxKind.UnknownKeyword,
				ts.SyntaxKind.AnyKeyword,
			]),
			options.ast_adapters,
		);
		const composite_rules = new CompositeStateTypeRules(nullable_type_rules, options.ast_adapters);
		this._boundary_rules = new TypeScriptBoundaryRuleAppender(
			{
				nullable_type_rules,
				composite_state_type: composite_rules,
				variable_declaration_index: options.indexes.variable_declaration_index,
				declaration_index: options.indexes.declaration_index,
				expression_declaration_rules: options.expressions.expression_declaration_rules,
				expression_operator_rules: options.expressions.expression_operator_rules,
				getattr_aliases: options.expressions.getattr_aliases,
				setattr_aliases: options.expressions.setattr_aliases,
				expression_names: options.expressions.expression_names,
				declaration_predicates: options.indexes.declaration_predicates,
			},
			options.ast_adapters,
		);
		this._expression_structure = new TypeScriptStructuralRules(
			options.expressions.operator_precedence,
			options.expressions.boolean_identity_analysis,
			options.ast_adapters.typescript,
		);
		this._conditional_rules = new TypeScriptConditionalRules(
			options.indexes.variable_declaration_index,
			options.indexes.declaration_index,
			options.expressions.expression_names,
			options.ast_adapters,
			options.expressions.expression_containers,
		);
		this._type_shape_rules = new TypeScriptTypeShapeRules(options.aliases.type_aliases, options.ast_adapters);
		this._rest_union_rule = new RestUnionRule(options.aliases.rest_union_aliases, options.ast_adapters.typescript);
	}

	/** Responsibilities: _type syntax rules_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		const { node, context } = request;
		this.verify_type_alias(node, context);
		const is_access_node =
			node.kind === ts.SyntaxKind.PropertyAccessExpression || node.kind === ts.SyntaxKind.ElementAccessExpression;
		if (is_access_node && this.append_access_conditionals(node, context)) {
			return;
		}
		this._boundary_rules.append(node, context);
		if (node.kind === ts.SyntaxKind.Parameter) {
			this._typescript.callable_declaration.parameter(node).visit(
				(parameter) => this._rest_union_rule.append_rule(parameter, context),
				() => undefined,
			);
		}
		this._expression_structure.append(node, context);
		this.verify_conditional_expression(node, context);
		this._type_shape_rules.append_type_rules(node, context);
	}

	/** Responsibilities: _source eligibility_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}
}
