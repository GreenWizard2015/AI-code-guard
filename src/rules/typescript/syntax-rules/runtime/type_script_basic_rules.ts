import type { DeclarationPredicatesContract } from "src/parser/analysis/protocols";
import { COMPLEX_DEFAULT, PARAMETER_PROPERTY, SINGULAR_PLURAL_ALIAS } from "src/parser/internals/constants";
import { TypeScriptAssignmentValuePredicates } from "src/parser/internals/type_script_assignment_value_predicates";
import { TypeScriptBooleanExpression } from "src/parser/internals/type_script_boolean_expression";
import { TypeScriptAliasPair } from "src/rules/typescript/syntax-rules/runtime/aliases/type_script_alias_pair";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { BooleanExpressionContract } from "src/runtime_protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { CallableRuleAppender } from "src/types";
import type {
	TypeScriptAssignmentValuePredicatesContract,
	TypeScriptVariableDeclarationIndexContract,
} from "src/typescript_analysis_protocols";
import type { TypeScriptBasicRulesContract } from "src/typescript_runtime_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _TypeScript parameter rules_, _alias rules_. **/
export class TypeScriptBasicRules implements TypeScriptBasicRulesContract {
	private readonly _boolean_expression: BooleanExpressionContract;
	private readonly _assignment_value_predicates: TypeScriptAssignmentValuePredicatesContract;
	private readonly _declaration_predicates: DeclarationPredicatesContract;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _alias_pair: TypeScriptAliasPair;

	/** Responsibilities: _complex parameter default rule_. **/
	private append_default_rule(parameter: ts.ParameterDeclaration, default_rule_appender: CallableRuleAppender): void {
		const initializer = parameter.initializer;
		if (initializer === undefined) {
			return;
		}
		if (this._assignment_value_predicates.primitive_expression(initializer)) {
			return;
		}
		if (this._assignment_value_predicates.enum_member_default(initializer)) {
			return;
		}
		default_rule_appender(parameter, COMPLEX_DEFAULT);
	}

	/** Responsibilities: _basic rule dependency initialization_. **/
	public constructor(
		variable_declaration_index: TypeScriptVariableDeclarationIndexContract,
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_names: ExpressionNamesContract,
		declaration_predicates: DeclarationPredicatesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._declaration_predicates = declaration_predicates;
		this._member_declarations = ast_adapters.declarations.members;
		this._alias_pair = new TypeScriptAliasPair({
			property_kinds: new Set([ts.SyntaxKind.PropertyDeclaration, ts.SyntaxKind.PropertySignature]),
			adapters: {
				declarations: ast_adapters.declarations,
				expressions: { shape: ast_adapters.expressions.shape },
				traversal: ast_adapters.compiler.traversal,
				type_nodes: ast_adapters.module_analysis.type_nodes,
			},
		});
		this._boolean_expression = new TypeScriptBooleanExpression(variable_declaration_index, ast_adapters);
		this._assignment_value_predicates = new TypeScriptAssignmentValuePredicates(
			this._boolean_expression,
			variable_declaration_index,
			declaration_index,
			expression_names,
			ast_adapters,
		);
	}

	/** Responsibilities: _parameter rule collection_. **/
	public append_parameter_rules(parameter_candidate: ts.Node, parameter_rule_appender: CallableRuleAppender): void {
		if (this._member_declarations.is_parameter(parameter_candidate)) {
			this.append_default_rule(parameter_candidate, parameter_rule_appender);
		}
		if (this._declaration_predicates.parameter_property(parameter_candidate)) {
			parameter_rule_appender(parameter_candidate, PARAMETER_PROPERTY);
		}
	}

	/** Responsibilities: _alias rule collection_. **/
	public append_alias_rules(alias_candidate: ts.Node, alias_rule_appender: CallableRuleAppender): void {
		if (this._alias_pair.alias_pair(alias_candidate)) {
			alias_rule_appender(alias_candidate, SINGULAR_PLURAL_ALIAS);
		}
	}
}
