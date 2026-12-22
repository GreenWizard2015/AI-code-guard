import type { BooleanExpressionContract } from "src/runtime_protocols";
import type { TypeScriptAssignmentContextContract } from "src/typescript_analysis_protocols";
import type {
	TypeScriptAstAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _assignment context_, _assignment operator classification_. **/
export class TypeScriptAssignmentContext implements TypeScriptAssignmentContextContract {
	private readonly _boolean_expression: BooleanExpressionContract;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _logical_assignment_kinds: Set<ts.SyntaxKind>;
	private readonly _function_like_kinds: ReadonlySet<ts.SyntaxKind>;

	/** Responsibilities: _binary assignment boundary_. **/
	private binary_boundary(child: ts.Node, parent: ts.BinaryExpression): boolean {
		if (this._boolean_expression.logical_operator(parent)) {
			return true;
		}
		return parent.operatorToken.kind === ts.SyntaxKind.EqualsToken && parent.right === child;
	}

	/** Responsibilities: _expression assignment boundary_. **/
	private assignment_boundary(child: ts.Node, boundary_node: ts.Node): boolean {
		if (this._expression_shape.is_binary_expression(boundary_node)) {
			return this.binary_boundary(child, boundary_node);
		}
		if (this._member_declarations.is_variable_declaration(boundary_node)) {
			return boundary_node.initializer === child;
		}
		if (this._member_declarations.is_binding_element(boundary_node)) {
			return boundary_node.initializer === child;
		}
		if (this._member_declarations.is_parameter(boundary_node)) {
			return boundary_node.initializer === child;
		}
		return false;
	}

	/** Responsibilities: _invoked callable identification_. **/
	private is_invoked_callable(callable_expression: ts.Node): boolean {
		let invocation = callable_expression.parent;
		while (this._expression_wrappers.is_parenthesized_expression(invocation)) {
			invocation = invocation.parent;
		}
		if (!this._expression_shape.is_call_expression(invocation)) {
			return false;
		}
		let callee: ts.Expression = invocation.expression;
		while (this._expression_wrappers.is_parenthesized_expression(callee)) {
			callee = callee.expression;
		}
		return callee === callable_expression;
	}

	/** Responsibilities: _assignment owner lookup_. **/
	private assignment_owner(expression: ts.BinaryExpression): ts.Node {
		let child: ts.Node = expression;
		let parent = expression.parent;
		while (parent.kind !== ts.SyntaxKind.SourceFile) {
			if (this._function_like_kinds.has(parent.kind) && !this.is_invoked_callable(parent)) {
				return parent;
			}
			if (this.assignment_boundary(child, parent)) {
				return parent;
			}
			child = parent;
			parent = parent.parent;
		}
		return parent;
	}

	/** Responsibilities: _assigned value classification_. **/
	private is_assigned_value(expression: ts.BinaryExpression): boolean {
		const owner = this.assignment_owner(expression);
		if (this._member_declarations.is_variable_declaration(owner)) {
			return owner.initializer !== undefined;
		}
		if (this._member_declarations.is_binding_element(owner)) {
			return owner.initializer !== undefined;
		}
		if (this._member_declarations.is_parameter(owner)) {
			return owner.initializer !== undefined;
		}
		if (!this._expression_shape.is_binary_expression(owner)) {
			return false;
		}
		return owner.operatorToken.kind === ts.SyntaxKind.EqualsToken;
	}

	/** Responsibilities: _assignment context initialization_. **/
	public constructor(boolean_expression: BooleanExpressionContract, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._boolean_expression = boolean_expression;
		this._expression_shape = ast_adapters.expressions.shape;
		this._expression_wrappers = ast_adapters.expressions.wrappers;
		this._member_declarations = ast_adapters.declarations.members;
		this._logical_assignment_kinds = new Set([
			ts.SyntaxKind.QuestionQuestionEqualsToken,
			ts.SyntaxKind.BarBarEqualsToken,
			ts.SyntaxKind.AmpersandAmpersandEqualsToken,
		]);
		this._function_like_kinds = new Set([
			ts.SyntaxKind.FunctionDeclaration,
			ts.SyntaxKind.MethodDeclaration,
			ts.SyntaxKind.Constructor,
			ts.SyntaxKind.GetAccessor,
			ts.SyntaxKind.SetAccessor,
			ts.SyntaxKind.FunctionExpression,
			ts.SyntaxKind.ArrowFunction,
			ts.SyntaxKind.MethodSignature,
			ts.SyntaxKind.CallSignature,
			ts.SyntaxKind.JSDocSignature,
			ts.SyntaxKind.ConstructSignature,
			ts.SyntaxKind.IndexSignature,
			ts.SyntaxKind.FunctionType,
			ts.SyntaxKind.JSDocFunctionType,
			ts.SyntaxKind.ConstructorType,
		]);
	}

	/** Responsibilities: _conditional assignment classification_. **/
	public conditional_assignment(conditional_assignment_node: ts.Node): boolean {
		if (!this._expression_shape.is_binary_expression(conditional_assignment_node)) {
			return false;
		}
		return this.is_assigned_value(conditional_assignment_node);
	}

	/** Responsibilities: _logical assignment classification_. **/
	public logical_assignment(logical_assignment_node: ts.Node): boolean {
		if (!this._expression_shape.is_binary_expression(logical_assignment_node)) {
			return false;
		}
		return this._logical_assignment_kinds.has(logical_assignment_node.operatorToken.kind);
	}
}
