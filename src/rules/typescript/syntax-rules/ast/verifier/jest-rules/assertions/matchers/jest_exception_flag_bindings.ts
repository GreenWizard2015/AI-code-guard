import { MatchedTypeScriptNode } from "src/rules/typescript/syntax-rules/ast/adapters/matched_type_script_node";
import { UnmatchedTypeScriptNode } from "src/rules/typescript/syntax-rules/ast/adapters/unmatched_type_script_node";
import { JestExceptionFlagScopeIndex } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/assertions/matchers/jest_exception_flag_scope_index";
import type { JestExceptionFlagAstAdapterDependencies } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/assertions/types";
import type { JestExceptionFlagBindingsContract } from "src/testing_protocols";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptNodeMatchAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstControlStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _exception flag assignment collection_, _catch-binding lookup_. **/
export class JestExceptionFlagBindings implements JestExceptionFlagBindingsContract {
	private readonly _scope_index: JestExceptionFlagScopeIndex;
	private readonly _expect_aliases: TypeScriptExpressionAliasesContract;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _statement_control: TypeScriptAstControlStatementAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;

	/** Responsibilities: _boolean assignment value classification_. **/
	private boolean_assignment_value(value: ts.Expression): boolean {
		if (value.kind === ts.SyntaxKind.TrueKeyword) {
			return true;
		}
		return value.kind === ts.SyntaxKind.FalseKeyword;
	}

	/** Responsibilities: _boolean assignment classification_. **/
	private boolean_assignment(assignment_node: ts.Node): TypeScriptNodeMatchAdapterProtocol<ts.BinaryExpression> {
		if (!this._expression_shape.is_binary_expression(assignment_node)) {
			return new UnmatchedTypeScriptNode<ts.BinaryExpression>(assignment_node);
		}
		if (assignment_node.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
			return new UnmatchedTypeScriptNode<ts.BinaryExpression>(assignment_node);
		}
		if (!this.boolean_assignment_value(assignment_node.right)) {
			return new UnmatchedTypeScriptNode<ts.BinaryExpression>(assignment_node);
		}
		return new MatchedTypeScriptNode(assignment_node);
	}

	/** Responsibilities: _exception flag assignment collection_. **/
	private append_boolean_assignment(candidate: ts.Node, flags: Set<ts.Node>): void {
		const assignment = this.boolean_assignment(candidate);
		assignment.map(
			(node) => {
				if (!this._expression_shape.is_identifier(node.left)) {
					return;
				}
				const declaration = this._scope_index.binding(node.left);
				if (declaration !== node.left) {
					flags.add(declaration);
				}
			},
			() => undefined,
		);
	}

	/** Responsibilities: _caught exception flag collection_. **/
	private append_catch_flags(search_root: ts.Node, flags: Set<ts.Node>): void {
		if (this._statement_control.is_try_statement(search_root) && search_root.catchClause !== undefined) {
			const visit = (child: ts.Node): void => {
				this.append_boolean_assignment(child, flags);
				this._traversal.for_each_child(child, visit);
			};
			visit(search_root.catchClause);
		}
		this._traversal.for_each_child(search_root, (child) => this.append_catch_flags(child, flags));
	}

	/** Responsibilities: _Jest exception flag dependencies_. **/
	public constructor(
		source_file: ts.SourceFile,
		expect_aliases: TypeScriptExpressionAliasesContract,
		adapters: JestExceptionFlagAstAdapterDependencies,
	) {
		this._scope_index = new JestExceptionFlagScopeIndex(source_file, adapters);
		this._expect_aliases = expect_aliases;
		this._expression_shape = adapters.expressions.shape;
		this._statement_control = adapters.statements.control;
		this._traversal = adapters.traversal;
	}

	/** Responsibilities: _callback exception flag indexing_. **/
	public exception_flags(callback: ts.ArrowFunction): ReadonlySet<ts.Node> {
		const flags = new Set<ts.Node>();
		this.append_catch_flags(callback.body, flags);
		return flags;
	}

	/** Responsibilities: _exception flag assertion matching_. **/
	public assertion_matches(node: ts.Node, flags: ReadonlySet<ts.Node>): boolean {
		if (!this._expression_shape.is_call_expression(node)) {
			return false;
		}
		if (!this._expression_shape.is_identifier(node.expression)) {
			return false;
		}
		const value = node.arguments.at(0);
		if (value === undefined || !this._expression_shape.is_identifier(value)) {
			return false;
		}
		if (!this._expect_aliases.receiver({ expression: node.expression, node })) {
			return false;
		}
		const declaration = this._scope_index.binding(value);
		return declaration !== value && flags.has(declaration);
	}
}
