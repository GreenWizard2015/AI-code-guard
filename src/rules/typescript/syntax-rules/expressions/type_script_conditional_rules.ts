import { CONDITIONAL_EXECUTION, LOGICAL_ASSIGNMENT, TERNARY } from "src/parser/internals/constants";
import { TypeScriptAssignmentContext } from "src/parser/internals/type_script_assignment_context";
import { TypeScriptAssignmentValuePredicates } from "src/parser/internals/type_script_assignment_value_predicates";
import { TypeScriptBooleanExpression } from "src/parser/internals/type_script_boolean_expression";
import { TypeScriptNonBooleanCallAnalysis } from "src/rules/typescript/syntax-rules/expressions/boolean/type_script_non_boolean_call_analysis";
import { TypeScriptConditionalParentIndex } from "src/rules/typescript/syntax-rules/expressions/type_script_conditional_parent_index";
import type { BooleanExpressionContract, ExpressionNamesContract } from "src/runtime_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { CallableRuleAppender } from "src/types";
import type {
	TypeScriptAssignmentContextContract,
	TypeScriptAssignmentValuePredicatesContract,
	TypeScriptConditionalParentIndexContract,
	TypeScriptConditionalRulesContract,
	TypeScriptConditionalSource,
	TypeScriptExpressionContainersContract,
	TypeScriptVariableDeclarationIndexContract,
} from "src/typescript_analysis_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _conditional expression diagnostics_, _conditional value analysis_. **/
export class TypeScriptConditionalRules implements TypeScriptConditionalRulesContract {
	private readonly _assignment_context: TypeScriptAssignmentContextContract;
	private readonly _assignment_value_predicates: TypeScriptAssignmentValuePredicatesContract;
	private readonly _boolean_expression: BooleanExpressionContract;
	private readonly _conditional_parent_index: TypeScriptConditionalParentIndexContract;
	private readonly _non_boolean_analysis: TypeScriptNonBooleanCallAnalysis;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _primitive_type_kinds: ReadonlySet<ts.SyntaxKind>;

	/** Responsibilities: _pure conditional classification_. **/
	private pure_conditional(pure_source: TypeScriptConditionalSource): boolean {
		return this._typescript.expression_construction.binary_expression(pure_source.node).visit(
			(node) => {
				if (!this._conditional_parent_index.conditional_parent(node)) {
					return false;
				}
				let parent = node.parent;
				while (true) {
					const next_parent = this._typescript.expression_shape.parenthesized_expression(parent).visit(
						(parenthesized) => parenthesized.parent,
						() => parent,
					);
					if (next_parent === parent) {
						break;
					}
					parent = next_parent;
				}
				const is_return = this._typescript.statement.return_statement(parent).visit(
					() => true,
					() => false,
				);
				if (is_return) {
					return false;
				}
				return !this._non_boolean_analysis.contains_non_boolean(node, pure_source.source_file);
			},
			() => false,
		);
	}

	/** Responsibilities: _conditional operand policy_. **/
	private requires_explicit_branch(value_source: TypeScriptConditionalSource): boolean {
		if (this.pure_conditional(value_source)) {
			return false;
		}
		const expression = value_source.node;
		return this._typescript.expression_construction.binary_expression(expression).visit(
			(binary_expression) =>
				!this._assignment_value_predicates.operand_allowed(
					binary_expression.left,
					binary_expression.right,
					value_source.source_file,
				),
			() => false,
		);
	}

	/** Responsibilities: _logical expression assignment context_. **/
	private ordinary_conditional_execution(conditional_source: TypeScriptConditionalSource): boolean {
		const branch_expression = conditional_source.node;
		return this._typescript.expression_construction.binary_expression(branch_expression).visit(
			(binary_expression) => {
				let parent = branch_expression.parent;
				while (true) {
					const next_parent = this._typescript.expression_shape.parenthesized_expression(parent).visit(
						(parenthesized) => parenthesized.parent,
						() => parent,
					);
					if (next_parent === parent) {
						break;
					}
					parent = next_parent;
				}
				const expression_statement = this._typescript.expression_shape.expression_statement(parent).visit(
					() => true,
					() => false,
				);
				if (!expression_statement && !this._conditional_parent_index.conditional_parent(binary_expression)) {
					return this.conditional_assignment_execution(conditional_source);
				}
				return this.requires_explicit_branch(conditional_source);
			},
			() => false,
		);
	}

	/** Responsibilities: _nullish fallback classification_. **/
	private non_boolean_fallback(fallback_source: TypeScriptConditionalSource): boolean {
		const { node: fallback, source_file } = fallback_source;
		return this._typescript.expression_construction.expression(fallback).visit(
			(expression) =>
				this._typescript.expression_construction.binary_expression(expression).visit(
					(binary_expression) => {
						if (!this._boolean_expression.logical_operator(binary_expression)) {
							return false;
						}
						return this._non_boolean_analysis.contains_non_boolean(binary_expression, source_file);
					},
					() => this._non_boolean_analysis.detects_nonboolean_call(expression, source_file),
				),
			() => false,
		);
	}

	/** Responsibilities: _conditional execution classification_. **/
	private is_conditional_execution(execution_source: TypeScriptConditionalSource): boolean {
		return this._typescript.expression_construction.binary_expression(execution_source.node).visit(
			(logical_expression) => {
				if (!this._boolean_expression.logical_operator(logical_expression)) {
					return false;
				}
				if (logical_expression.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken) {
					return this.non_boolean_fallback({
						node: logical_expression.right,
						source_file: execution_source.source_file,
					});
				}
				return this.ordinary_conditional_execution(execution_source);
			},
			() => false,
		);
	}

	/** Responsibilities: _conditional assignment execution_. **/
	private conditional_assignment_execution(assignment_source: TypeScriptConditionalSource): boolean {
		const assignment_expression = assignment_source.node;
		return this._typescript.expression_construction.binary_expression(assignment_expression).visit(
			(binary_expression) => {
				if (!this._assignment_context.conditional_assignment(binary_expression)) {
					return false;
				}
				if (!this._non_boolean_analysis.contains_non_boolean(binary_expression, assignment_source.source_file)) {
					return false;
				}
				return this.requires_explicit_branch(assignment_source);
			},
			() => false,
		);
	}

	/** Responsibilities: _primitive type identification_. **/
	private primitive_assignment(node: ts.ConditionalExpression): boolean {
		const parent = node.parent;
		return this._typescript.member_declaration.variable_declaration(parent).visit(
			(declaration) => {
				if (declaration.initializer !== node) {
					return false;
				}
				if (declaration.type === undefined) {
					return false;
				}
				return this._primitive_type_kinds.has(declaration.type.kind);
			},
			() => false,
		);
	}

	/** Responsibilities: _ternary rule classification_. **/
	private append_ternary(candidate: ts.Node): boolean {
		return this._typescript.expression_construction.conditional_expression(candidate).visit(
			(conditional) => {
				const complex_true = !this._assignment_value_predicates.primitive_expression(conditional.whenTrue);
				const complex_false = !this._assignment_value_predicates.primitive_expression(conditional.whenFalse);
				const complex_branch = complex_true || complex_false;
				if (!complex_branch) {
					return false;
				}
				if (this.primitive_assignment(conditional)) {
					return false;
				}
				return true;
			},
			() => false,
		);
	}

	/** Responsibilities: _conditional execution classification_. **/
	private append_conditional_execution(execution_source: TypeScriptConditionalSource): boolean {
		const { node: candidate, source_file } = execution_source;
		return this._typescript.expression_construction.call_expression(candidate).visit(
			(call_expression) => call_expression.questionDotToken !== undefined,
			() =>
				this._typescript.expression_construction.expression(candidate).visit(
					(expression) => {
						if (this._typescript.binding_analysis.optional_chain_access(expression)) {
							return true;
						}
						const source: TypeScriptConditionalSource = { node: expression, source_file };
						return this.is_conditional_execution(source);
					},
					() => false,
				),
		);
	}

	/** Responsibilities: _conditional rule composition_. **/
	public constructor(
		variable_declaration_index: TypeScriptVariableDeclarationIndexContract,
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_names: ExpressionNamesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
		expression_containers: TypeScriptExpressionContainersContract,
	) {
		this._typescript = ast_adapters.typescript;
		this._primitive_type_kinds = new Set([
			ts.SyntaxKind.StringKeyword,
			ts.SyntaxKind.NumberKeyword,
			ts.SyntaxKind.BooleanKeyword,
			ts.SyntaxKind.BigIntKeyword,
			ts.SyntaxKind.NullKeyword,
			ts.SyntaxKind.UndefinedKeyword,
		]);
		this._boolean_expression = new TypeScriptBooleanExpression(variable_declaration_index, ast_adapters);
		this._non_boolean_analysis = new TypeScriptNonBooleanCallAnalysis(
			this._boolean_expression,
			ast_adapters.typescript,
		);
		this._assignment_context = new TypeScriptAssignmentContext(this._boolean_expression, ast_adapters);
		this._conditional_parent_index = new TypeScriptConditionalParentIndex(
			expression_containers,
			ast_adapters.typescript,
		);
		this._assignment_value_predicates = new TypeScriptAssignmentValuePredicates(
			this._boolean_expression,
			variable_declaration_index,
			declaration_index,
			expression_names,
			ast_adapters,
		);
	}

	/** Responsibilities: _conditional rule collection_. **/
	public append(candidate_node: ts.Node, source_file: ts.SourceFile, append_rule: CallableRuleAppender): void {
		if (this._assignment_context.logical_assignment(candidate_node)) {
			append_rule(candidate_node, LOGICAL_ASSIGNMENT);
		}
		if (this.append_ternary(candidate_node)) {
			append_rule(candidate_node, TERNARY);
		}
		if (this.append_conditional_execution({ node: candidate_node, source_file })) {
			append_rule(candidate_node, CONDITIONAL_EXECUTION);
		}
	}
}
