import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstTraversalAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstControlStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import type {
	TypeScriptModuleExpressionConstructionAdapterProtocol,
	TypeScriptModuleStatementAdapterProtocol,
} from "src/type_script_module_match_adapter_protocols";
import type {
	TypeScriptClassDecisionFieldIndex,
	TypeScriptClassDecisionFieldsContract,
} from "src/typescript_analysis_protocols";
import ts from "typescript";

/** Responsibilities: _decision fields_, _error context fields_. **/
export class TypeScriptClassDecisionFields implements TypeScriptClassDecisionFieldsContract {
	private readonly _declaration: ts.ClassLikeDeclaration;
	private readonly _decision_fields: Set<string>;
	private readonly _error_context_fields: Set<string>;
	private readonly _control_statements: TypeScriptAstControlStatementAdapterProtocol;
	private readonly _statements: TypeScriptModuleStatementAdapterProtocol;
	private readonly _expressions: TypeScriptModuleExpressionConstructionAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;

	/** Responsibilities: _comparison operators_. **/
	private boolean_operator(kind: ts.SyntaxKind): boolean {
		return [
			ts.SyntaxKind.EqualsEqualsToken,
			ts.SyntaxKind.EqualsEqualsEqualsToken,
			ts.SyntaxKind.ExclamationEqualsToken,
			ts.SyntaxKind.ExclamationEqualsEqualsToken,
			ts.SyntaxKind.GreaterThanToken,
			ts.SyntaxKind.GreaterThanEqualsToken,
			ts.SyntaxKind.LessThanToken,
			ts.SyntaxKind.LessThanEqualsToken,
			ts.SyntaxKind.InstanceOfKeyword,
			ts.SyntaxKind.InKeyword,
		].includes(kind);
	}

	/** Responsibilities: _decision statement conditions_. **/
	private decision_statement_expressions(statement_candidate: ts.Node): ts.Node[] {
		if (this._control_statements.is_if_statement(statement_candidate)) {
			return [statement_candidate.expression];
		}
		if (this._control_statements.is_switch_statement(statement_candidate)) {
			return [statement_candidate.expression];
		}
		return this._statements.while_statement(statement_candidate).visit(
			(statement) => [statement.expression],
			() =>
				this._statements.post_condition_loop(statement_candidate).visit(
					(statement) => [statement.expression],
					() => [],
				),
		);
	}

	/** Responsibilities: _for-loop decision condition_. **/
	private for_condition(statement: ts.ForStatement): ts.Node[] {
		if (statement.condition === undefined) {
			return [];
		}
		return [statement.condition];
	}

	/** Responsibilities: _boolean binary decision condition_. **/
	private boolean_expression(binary: ts.BinaryExpression): ts.Node[] {
		if (!this.boolean_operator(binary.operatorToken.kind)) {
			return [];
		}
		return [binary];
	}

	/** Responsibilities: _expression decision conditions_. **/
	private expression_decision_expressions(expression_candidate: ts.Node): ts.Node[] {
		const conditional = this._expressions.conditional_expression(expression_candidate).visit(
			(conditional_expression) => [conditional_expression.condition],
			() => [],
		);
		if (conditional.length > 0) {
			return conditional;
		}
		const loop = this._statements.for_statement(expression_candidate).visit(
			(for_statement) => this.for_condition(for_statement),
			() => [],
		);
		if (loop.length > 0) {
			return loop;
		}
		return this._expressions.binary_expression(expression_candidate).visit(
			(binary) => this.boolean_expression(binary),
			() => [],
		);
	}

	/** Responsibilities: _decision conditions_. **/
	private decision_expressions(candidate_node: ts.Node): ts.Node[] {
		const statement_expressions = this.decision_statement_expressions(candidate_node);
		if (statement_expressions.length > 0) {
			return statement_expressions;
		}
		return this.expression_decision_expressions(candidate_node);
	}

	/** Responsibilities: _class field references_. **/
	private append_field_reads(root: ts.Node, target: Set<string>): void {
		const pending: ts.Node[] = [root];
		while (pending.length > 0) {
			const node = pending.pop();
			if (node === undefined) {
				continue;
			}
			if (this._expression_shape.is_property_access(node)) {
				const is_this_field = node.expression.kind === ts.SyntaxKind.ThisKeyword;
				if (is_this_field) {
					target.add(node.name.text);
				}
			}
			this._traversal.for_each_child(node, (child) => {
				pending.push(child);
			});
		}
	}

	/** Responsibilities: _decision field references_. **/
	private append_decision_reads(expressions: readonly ts.Node[]): void {
		for (const expression of expressions) {
			this.append_field_reads(expression, this._decision_fields);
		}
	}
	/** Responsibilities: _class declaration state_. **/
	public constructor(declaration: ts.ClassLikeDeclaration, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._declaration = declaration;
		this._control_statements = ast_adapters.statements.control;
		this._statements = ast_adapters.typescript.statement;
		this._expressions = ast_adapters.typescript.expression_construction;
		this._expression_shape = ast_adapters.expressions.shape;
		this._traversal = ast_adapters.compiler.traversal;
		this._decision_fields = new Set();
		this._error_context_fields = new Set();
	}

	/** Responsibilities: _decision field index_. **/
	public collect(): TypeScriptClassDecisionFieldIndex {
		const pending: ts.Node[] = [this._declaration];
		while (pending.length > 0) {
			const node = pending.pop();
			if (node === undefined) {
				continue;
			}
			this.append_decision_reads(this.decision_expressions(node));
			if (this._control_statements.is_throw_statement(node)) {
				this.append_field_reads(node.expression, this._error_context_fields);
			}
			this._traversal.for_each_child(node, (child) => {
				pending.push(child);
			});
		}
		return {
			decision_fields: this._decision_fields,
			error_context_fields: this._error_context_fields,
		};
	}
}
