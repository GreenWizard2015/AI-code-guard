import type { RuleContextContract } from "src/linting/types";
import {
	BASIC_ALIAS_NODE_KINDS,
	BOUNDARY_RULE_NODE_KINDS,
	COMPOSITE_STATE_TYPE,
	EXCEPTION_RAISING,
	EXPRESSION_RULE_FLAGS,
	EXPRESSION_RULE_FLAGS_BY_KIND,
	GETATTR,
	LARGE_UNION,
	NULLABLE_DOMAIN_TYPE,
	SETATTR,
	UNION_CONTRACT_BYPASS,
} from "src/parser/internals/constants";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import { TypeScriptExpressionTerminalRules } from "src/rules/typescript/syntax-rules/expressions/type_script_expression_terminal_rules";
import { TypeScriptBasicRules } from "src/rules/typescript/syntax-rules/runtime/type_script_basic_rules";
import { ExternalAstAdapterDelegateAnalysis } from "src/rules/typescript/syntax-rules/types/external_ast_adapter_delegate_analysis";
import { ExternalAstBoundaryStructureAnalysis } from "src/rules/typescript/syntax-rules/types/external_ast_boundary_structure_analysis";
import { UnionTypeBypass } from "src/rules/typescript/syntax-rules/types/shapes/union_type_bypass";
import type {
	DynamicCallRuleRequest,
	TestExceptionRuleRequest,
	UnionLimitRuleRequest,
} from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptBoundaryRuleAppenderOptions } from "src/rules/typescript/syntax-rules/types/types";
import type { CompositeStateTypeRulesContract, NullableTypeRulesContract } from "src/runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstControlStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import { TestPathKind } from "src/types";
import type { CallableRuleAppender } from "src/types";
import type { TypeScriptBoundaryRuleAppenderContract } from "src/typescript_analysis_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type { TypeScriptBasicRulesContract, TypeScriptExpressionRuleContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _callable boundary diagnostics_, _type boundary diagnostics_. **/
export class TypeScriptBoundaryRuleAppender implements TypeScriptBoundaryRuleAppenderContract {
	private readonly max_union_types = 3;
	private readonly _basic_rules: TypeScriptBasicRulesContract;
	private readonly _expression_declaration_rules: TypeScriptExpressionRuleContract;
	private readonly _expression_operator_rules: TypeScriptExpressionRuleContract;
	private readonly _expression_terminal_rules: TypeScriptExpressionRuleContract;
	private readonly _getattr_aliases: TypeScriptExpressionAliasesContract;
	private readonly _setattr_aliases: TypeScriptExpressionAliasesContract;
	private readonly _nullable_type_rules: NullableTypeRulesContract;
	private readonly _union_contract_bypass: UnionTypeBypass;
	private readonly _composite_state_type: CompositeStateTypeRulesContract;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _expression_shapes: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _control_statements: TypeScriptAstControlStatementAdapterProtocol;
	private readonly _external_ast_protocols: ExternalAstBoundaryStructureAnalysis;
	private readonly _external_ast_delegates: ExternalAstAdapterDelegateAnalysis;

	/** Responsibilities: _count flattened union alternatives_. **/
	private union_alternative_count(node: ts.TypeNode): number {
		if (this._type_nodes.is_parenthesized_type(node)) {
			return this.union_alternative_count(node.type);
		}
		if (!this._type_nodes.is_union_type(node)) {
			return 1;
		}
		return node.types.reduce((total, member) => total + this.union_alternative_count(member), 0);
	}

	/** Responsibilities: _aggregation callable boundary rules_. **/
	private append_call_rules(call_candidate: ts.Node, call_context: RuleContextContract): void {
		if (this._expression_shapes.is_call_expression(call_candidate)) {
			this.append_dynamic_calls({ call: call_candidate, context: call_context });
		}
		if (this._type_nodes.is_union_type(call_candidate)) {
			this.append_union_limit({ candidate: call_candidate, context: call_context });
		}
	}

	/** Responsibilities: _dynamic builtin call rules_. **/
	private append_dynamic_calls(request: DynamicCallRuleRequest): void {
		const { call, context } = request;
		if (!this._expression_shapes.is_identifier(call.expression)) {
			return;
		}
		if (this._getattr_aliases.receiver({ expression: call.expression, node: call })) {
			context.for_node(call).append_rule(GETATTR);
		}
		if (this._setattr_aliases.receiver({ expression: call.expression, node: call })) {
			context.for_node(call).append_rule(SETATTR);
		}
	}

	/** Responsibilities: _external API union recognition_. **/
	private external_api_union(candidate: ts.Node): boolean {
		if (this._external_ast_protocols.api_protocol_member(candidate)) {
			return true;
		}
		if (this._external_ast_protocols.contains_external_alias(candidate)) {
			return true;
		}
		const source_uses_typescript = this._external_ast_protocols.imports_typescript(candidate.getSourceFile());
		return this._external_ast_delegates.external_api_delegate(candidate, source_uses_typescript);
	}

	/** Responsibilities: _large union rule_. **/
	private append_union_limit(request: UnionLimitRuleRequest): void {
		const { candidate, context } = request;
		if (this.external_api_union(candidate)) {
			return;
		}
		if (this.union_alternative_count(candidate) > this.max_union_types) {
			context.for_node(candidate).append_rule(LARGE_UNION);
		}
	}

	/** Responsibilities: _aggregation union nullable boundary_. **/
	private append_union_rules(union_candidate: ts.Node, union_context: RuleContextContract): void {
		if (this.external_api_union(union_candidate)) {
			return;
		}
		if (this._nullable_type_rules.nullable_type(union_candidate)) {
			union_context.for_node(union_candidate).append_rule(NULLABLE_DOMAIN_TYPE);
		}
		if (this._union_contract_bypass.bypass(union_candidate)) {
			union_context.for_node(union_candidate).append_rule(UNION_CONTRACT_BYPASS);
		}
		if (this._composite_state_type.violation(union_candidate)) {
			union_context.for_node(union_candidate).append_rule(COMPOSITE_STATE_TYPE);
		}
	}

	/** Responsibilities: _aggregation inline composite union_. **/
	private append_union_types(type_candidate: ts.Node, type_context: RuleContextContract): void {
		const call_candidate =
			this._expression_shapes.is_call_expression(type_candidate) || this._type_nodes.is_union_type(type_candidate);
		const composite_candidate =
			this._member_declarations.is_parameter(type_candidate) ||
			this._member_declarations.is_property_declaration(type_candidate) ||
			this._member_declarations.is_property_signature(type_candidate) ||
			this._type_nodes.is_union_type(type_candidate) ||
			this._type_nodes.is_intersection_type(type_candidate);
		if (!call_candidate && !composite_candidate) {
			return;
		}
		this.append_call_rules(type_candidate, type_context);
		if (composite_candidate) {
			this.append_union_rules(type_candidate, type_context);
		}
	}

	/** Responsibilities: _test exception reporting_. **/
	private append_test_exception(request: TestExceptionRuleRequest): void {
		const { candidate, context } = request;
		if (!context.state().source.path_kinds.has(TestPathKind.TestFileName)) {
			return;
		}
		if (this._control_statements.is_throw_statement(candidate)) {
			context.for_node(candidate).append_rule(EXCEPTION_RAISING);
		}
	}

	/** Responsibilities: _expression rule dispatch_. **/
	private append_expression_rules(
		candidate: ts.Node,
		append_rule: CallableRuleAppender,
		context: RuleContextContract,
	): void {
		const expression_rule_flags = EXPRESSION_RULE_FLAGS_BY_KIND.get(candidate.kind);
		if (expression_rule_flags === undefined) {
			return;
		}
		const stage_timer = context.state().analysis.stage_timer;
		if ((expression_rule_flags & EXPRESSION_RULE_FLAGS.declaration) !== 0) {
			this._expression_declaration_rules.append(candidate, append_rule, stage_timer);
		}
		if ((expression_rule_flags & EXPRESSION_RULE_FLAGS.operator) !== 0) {
			this._expression_operator_rules.append(candidate, append_rule, stage_timer);
		}
		if ((expression_rule_flags & EXPRESSION_RULE_FLAGS.terminal) !== 0) {
			this._expression_terminal_rules.append(candidate, append_rule, stage_timer);
		}
	}

	/** Responsibilities: _basic type rule initialization_. **/
	public constructor(options: TypeScriptBoundaryRuleAppenderOptions, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._getattr_aliases = options.getattr_aliases;
		this._setattr_aliases = options.setattr_aliases;
		this._union_contract_bypass = new UnionTypeBypass(new Set([ts.SyntaxKind.UnionType]), ast_adapters.typescript);
		this._basic_rules = new TypeScriptBasicRules(
			options.variable_declaration_index,
			options.declaration_index,
			options.expression_names,
			options.declaration_predicates,
			ast_adapters,
		);
		this._expression_declaration_rules = options.expression_declaration_rules;
		this._expression_operator_rules = options.expression_operator_rules;
		this._expression_terminal_rules = new TypeScriptExpressionTerminalRules(
			options.variable_declaration_index,
			options.declaration_index,
			options.expression_names,
			ast_adapters,
		);
		this._nullable_type_rules = options.nullable_type_rules;
		this._composite_state_type = options.composite_state_type;
		this._type_nodes = ast_adapters.module_analysis.type_nodes;
		this._external_ast_protocols = new ExternalAstBoundaryStructureAnalysis(ast_adapters);
		this._external_ast_delegates = new ExternalAstAdapterDelegateAnalysis(ast_adapters);
		this._member_declarations = ast_adapters.declarations.members;
		this._expression_shapes = ast_adapters.expressions.shape;
		this._control_statements = ast_adapters.statements.control;
	}

	/** Responsibilities: _boundary rule application_. **/
	public append(boundary_candidate: ts.Node, boundary_context: RuleContextContract): void {
		if (!BOUNDARY_RULE_NODE_KINDS.has(boundary_candidate.kind)) {
			return;
		}
		const append_rule: CallableRuleAppender = (node, rule_id): void => {
			boundary_context.for_node(node).append_rule(rule_id);
		};
		if (BASIC_ALIAS_NODE_KINDS.has(boundary_candidate.kind)) {
			this._basic_rules.append_alias_rules(boundary_candidate, append_rule);
		}
		if (this._member_declarations.is_parameter(boundary_candidate)) {
			this._basic_rules.append_parameter_rules(boundary_candidate, append_rule);
		}
		this.append_expression_rules(boundary_candidate, append_rule, boundary_context);
		this.append_test_exception({ candidate: boundary_candidate, context: boundary_context });
		this.append_union_types(boundary_candidate, boundary_context);
	}
}
