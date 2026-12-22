import type {
	CallableBodyAnalyzer,
	CallableNodeReferenceClassifier,
	CallableReturnCandidateMatcher,
	TypeScriptCallableDeclarationAdapters,
} from "src/linting/test-support/types";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstControlStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import { SyntaxKind } from "typescript";
import type ts from "typescript";

/** Responsibilities: _object return analysis_, _local reference classification_. **/
export class FakeObjectReturnAnalysis {
	private readonly _declarations: TypeScriptCallableDeclarationAdapters;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;
	private readonly _control_statements: TypeScriptAstControlStatementAdapterProtocol;

	/** Responsibilities: _reference traversal_. **/
	private returned_reference(candidate: ts.Node, classify_reference: CallableNodeReferenceClassifier): boolean {
		let references_local = false;
		const find_reference = (expression_node: ts.Node): void => {
			if (classify_reference(expression_node)) {
				references_local = true;
			}
			this._traversal.for_each_child(expression_node, find_reference);
		};
		this._traversal.for_each_child(candidate, find_reference);
		return references_local;
	}

	/** Responsibilities: _body return analysis_. **/
	private body_returns_local(
		body: ts.ConciseBody,
		callable: ts.FunctionLikeDeclaration,
		match_return: CallableReturnCandidateMatcher,
	): boolean {
		if (body.kind !== SyntaxKind.Block) {
			return false;
		}
		let returned = false;
		const visit = (candidate: ts.Node): void => {
			if (returned) {
				return;
			}
			if (candidate.kind === SyntaxKind.ReturnStatement) {
				returned = match_return(candidate);
				return;
			}
			if (candidate !== callable && this._declarations.callables.is_function_like(candidate)) {
				return;
			}
			if (candidate !== body && candidate.kind === SyntaxKind.Block) {
				return;
			}
			this._traversal.for_each_child(candidate, visit);
		};
		visit(body);
		return returned;
	}

	/** Responsibilities: _callable return analysis_. **/
	private callable_returns_local(node: ts.Node, analyze_body: CallableBodyAnalyzer): boolean {
		let owner = node;
		while (true) {
			if (this._declarations.callables.is_function_like(owner)) {
				return this._declarations.callables.executable_function_like(owner).evaluate(
					() => false,
					(callable, body) => analyze_body(body, callable),
				);
			}
			if (this._declarations.named.is_source_file(owner) || owner.parent === undefined) {
				return false;
			}
			owner = owner.parent;
		}
	}

	/** Responsibilities: _direct callable object return_. **/
	private direct_object_return(declaration: ts.Node, object_literal: ts.ObjectLiteralExpression): boolean {
		if (
			!this._control_statements.is_return_statement(declaration) ||
			declaration.expression !== object_literal
		) {
			return false;
		}
		return this.callable_returns_local(declaration, () => true);
	}

	/** Responsibilities: _analysis dependencies_. **/
	public constructor(
		declarations: TypeScriptCallableDeclarationAdapters,
		expression_shape: TypeScriptAstExpressionShapeAdapterProtocol,
		traversal: TypeScriptAstTraversalAdapterProtocol,
		control_statements: TypeScriptAstControlStatementAdapterProtocol,
	) {
		this._declarations = declarations;
		this._expression_shape = expression_shape;
		this._traversal = traversal;
		this._control_statements = control_statements;
	}

	/** Responsibilities: _local reference classification_. **/
	public local_reference(expression_node: ts.Node, target_name: string): boolean {
		if (!this._expression_shape.is_identifier(expression_node) || expression_node.text !== target_name) {
			return false;
		}
		const parent = expression_node.parent;
		const is_property_name =
			(this._expression_shape.is_property_access(parent) && parent.name === expression_node) ||
			(this._expression_shape.is_property_assignment(parent) && parent.name === expression_node);
		return !is_property_name;
	}

	/** Responsibilities: _local object return_. **/
	public local_object_return(object_literal: ts.ObjectLiteralExpression): boolean {
		const declaration = object_literal.parent;
		if (this.direct_object_return(declaration, object_literal)) {
			return true;
		}
		if (!this._declarations.members.is_variable_declaration(declaration)) {
			return false;
		}
		if (!this._expression_shape.is_identifier(declaration.name)) {
			return false;
		}
		const target_name = declaration.name.text;
		const classify_reference = (node: ts.Node): boolean => this.local_reference(node, target_name);
		const match_return = (candidate: ts.Node): boolean => this.returned_reference(candidate, classify_reference);
		const analyze_body = (body: ts.ConciseBody, callable: ts.FunctionLikeDeclaration): boolean =>
			this.body_returns_local(body, callable, match_return);
		return this.callable_returns_local(declaration.parent, analyze_body);
	}
}
