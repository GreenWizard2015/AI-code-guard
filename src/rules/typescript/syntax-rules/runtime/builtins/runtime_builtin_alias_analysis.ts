import { TYPESCRIPT_PROTOTYPE_NAME } from "src/constants";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	RuntimeBuiltinAliasAnalysisContract,
	RuntimeBuiltinAliasDeclarationContext,
} from "src/rules/typescript/syntax-rules/runtime/builtins/types";
import type { RuntimeAliasScopeContract, TypeScriptProxyExpressionsContract } from "src/typescript_analysis_protocols";
import { NodeFlags, SyntaxKind } from "typescript";
import type ts from "typescript";

/** Responsibilities: _prototype alias state_, _prototype alias targets_. **/
export class RuntimeBuiltinAliasAnalysis implements RuntimeBuiltinAliasAnalysisContract {
	private readonly _scope: RuntimeAliasScopeContract;
	private readonly _proxy_expressions: TypeScriptProxyExpressionsContract;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;

	/** Responsibilities: _assignment alias matching_. **/
	private assignment_matches_alias(child: ts.BinaryExpression, name: string, scope: ts.Node): boolean {
		if (child.operatorToken.kind !== SyntaxKind.EqualsToken) {
			return false;
		}
		if (!this._expression_shape.is_identifier(child.left) || child.left.text !== name) {
			return false;
		}
		return this._scope.contains(scope, child);
	}

	/** Responsibilities: _mutable alias assignment state_. **/
	private assignment_state(child: ts.Node, current_state: boolean, name: string, scope: ts.Node): boolean {
		if (!this._expression_shape.is_binary_expression(child)) {
			return current_state;
		}
		if (!this.assignment_matches_alias(child, name, scope)) {
			return current_state;
		}
		const assignment_targets_prototype = this._proxy_expressions.contains_property(
			child.right,
			TYPESCRIPT_PROTOTYPE_NAME,
		);
		if (!this._scope.conditional_write(child, scope)) {
			return assignment_targets_prototype;
		}
		if (current_state) {
			return true;
		}
		return assignment_targets_prototype;
	}

	/** Responsibilities: _declaration alias name_. **/
	private mutable_alias_name(context: RuntimeBuiltinAliasDeclarationContext): string {
		const declaration = context.declaration;
		if (
			(context.declaration_list.flags & NodeFlags.Let) === 0 ||
			!this.mutable_alias(declaration, context.usage)
		) {
			return "";
		}
		return declaration.name.getText();
	}

	/** Responsibilities: _declaration alias name_. **/
	private alias_name(declaration: ts.VariableDeclaration, usage: ts.Node): string {
		const declaration_list = declaration.parent;
		if (!this._member_declarations.is_declaration_list(declaration_list)) {
			return "";
		}
		if (!this._scope.visible(declaration, usage)) {
			return "";
		}
		const initializer = declaration.initializer;
		if (initializer === undefined) {
			return "";
		}
		if ((declaration_list.flags & NodeFlags.Const) !== 0) {
			return this.constant_alias_name(declaration.name.getText(), initializer);
		}
		return this.mutable_alias_name({ declaration, usage, declaration_list });
	}

	/** Responsibilities: _constant prototype alias_. **/
	private constant_alias_name(variable_name: string, initializer: ts.Expression): string {
		if (!this._proxy_expressions.contains_property(initializer, TYPESCRIPT_PROTOTYPE_NAME)) {
			return "";
		}
		return variable_name;
	}

	/** Responsibilities: _prototype alias name collection_. **/
	private append_alias_names(node: ts.Node, usage: ts.Node, aliases: Set<string>): void {
		if (this._member_declarations.is_variable_declaration(node)) {
			if (this._expression_shape.is_identifier(node.name)) {
				const name = this.alias_name(node, usage);
				if (name.length > 0) {
					aliases.add(name);
				}
			}
		}
		this._traversal.for_each_child(node, (child) => this.append_alias_names(child, usage, aliases));
	}

	/** Responsibilities: _prototype alias analysis initialization_. **/
	public constructor(
		scope: RuntimeAliasScopeContract,
		proxy_expressions: TypeScriptProxyExpressionsContract,
		expression_shape: TypeScriptAstExpressionShapeAdapterProtocol,
		member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol,
		traversal: TypeScriptAstTraversalAdapterProtocol,
	) {
		this._scope = scope;
		this._proxy_expressions = proxy_expressions;
		this._expression_shape = expression_shape;
		this._member_declarations = member_declarations;
		this._traversal = traversal;
	}

	/** Responsibilities: _mutable prototype alias_. **/
	public mutable_alias(declaration: ts.VariableDeclaration, mutation: ts.Node): boolean {
		const initializer = declaration.initializer;
		if (initializer === undefined) {
			return false;
		}
		const scope = this._scope.lexical_scope(declaration);
		const name = declaration.name.getText();
		let points_to_prototype = this._proxy_expressions.contains_property(initializer, TYPESCRIPT_PROTOTYPE_NAME);
		const visit = (child: ts.Node): void => {
			if (child === mutation || child.pos >= mutation.pos) {
				return;
			}
			points_to_prototype = this.assignment_state(child, points_to_prototype, name, scope);
			this._traversal.for_each_child(child, visit);
		};
		visit(scope);
		return points_to_prototype;
	}

	/** Responsibilities: _prototype alias target_. **/
	public target(node: ts.Node, left_chain: readonly string[]): boolean {
		const aliases = new Set<string>();
		this.append_alias_names(node.getSourceFile(), node, aliases);
		return left_chain.some((name) => aliases.has(name));
	}
}
