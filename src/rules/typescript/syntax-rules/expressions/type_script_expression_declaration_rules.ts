import { RULE_IDS } from "src/linting/constants";
import { OVERLOAD } from "src/parser/internals/constants";
import type { TypeScriptOverloadRulesContract } from "src/rules/typescript/syntax-rules/expressions/protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { CallableRuleAppender } from "src/types";
import type { TypeScriptExpressionRuleContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _callable declaration rules_, _explicit return requirements_. **/
export class TypeScriptExpressionDeclarationRules implements TypeScriptExpressionRuleContract {
	private readonly _overload_rules: TypeScriptOverloadRulesContract;
	private readonly _return_type_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _variable_return_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _callable argument container_. **/
	private argument_container(child: ts.Node, parent: ts.Node): boolean {
		return this._typescript.expression_construction.call_expression(parent).visit(
			(call) => call.expression !== child,
			() =>
				this._typescript.expression_construction.new_expression(parent).visit(
					(expression) => expression.expression !== child,
					() => false,
				),
		);
	}

	/** Responsibilities: _callable parent boundary classification_. **/
	private callable_boundary(child: ts.Node, parent: ts.Node): boolean {
		const variable_declaration = this._typescript.member_declaration.variable_declaration(parent).visit(
			() => true,
			() => false,
		);
		if (variable_declaration) {
			return true;
		}
		const callable_declaration = this._typescript.callable_declaration.function_like(parent).visit(
			() => true,
			() => false,
		);
		if (callable_declaration) {
			return true;
		}
		return this.argument_container(child, parent);
	}

	/** Responsibilities: _callable parent resolution_. **/
	private callable_parent(node: ts.FunctionLikeDeclaration): ts.Node {
		let child: ts.Node = node;
		let parent = node.parent;
		while (
			!this._typescript.syntax.source_file(parent).visit(
				() => true,
				() => false,
			)
		) {
			if (this.callable_boundary(child, parent)) {
				return parent;
			}
			child = parent;
			parent = parent.parent;
		}
		return parent;
	}

	/** Responsibilities: _callback return annotation_. **/
	private missing_variable_return(node: ts.FunctionLikeDeclaration): boolean {
		if (!this._variable_return_kinds.has(node.kind)) {
			return false;
		}
		const parent = this.callable_parent(node);
		return this._typescript.member_declaration.variable_declaration(parent).visit(
			(declaration) =>
				this._typescript.syntax.identifier(declaration.name).visit(
					() => declaration.type === undefined && node.type === undefined,
					() => false,
				),
			() => false,
		);
	}

	/** Responsibilities: _missing callable result annotation_. **/
	private missing_return(node: ts.SignatureDeclaration): boolean {
		switch (node.kind) {
			case ts.SyntaxKind.FunctionDeclaration:
			case ts.SyntaxKind.MethodDeclaration:
			case ts.SyntaxKind.GetAccessor:
			case ts.SyntaxKind.MethodSignature:
				return node.type === undefined;
			case ts.SyntaxKind.ArrowFunction:
			case ts.SyntaxKind.FunctionExpression:
				return this._typescript.expression_construction.arrow_function(node).visit(
					(arrow_function) => this.missing_variable_return(arrow_function),
					() =>
						this._typescript.callable_declaration.function_expression(node).visit(
							(function_expression) => this.missing_variable_return(function_expression),
							() => false,
						),
				);
			default:
				return false;
		}
	}

	/** Responsibilities: _overload declaration classification_. **/
	private overloaded_declaration(node: ts.Node): boolean {
		return this._typescript.callable_declaration.function_declaration(node).visit(
			(declaration) => this._overload_rules.function_overload(declaration),
			() =>
				this._typescript.callable_declaration.method_declaration(node).visit(
					(method) => this._overload_rules.class_method_overload(method),
					() =>
						this._typescript.callable_declaration.method_signature(node).visit(
							(method) => this._overload_rules.interface_method_overload(method),
							() =>
								this._typescript.callable_declaration.call_signature_declaration(node).visit(
									(signature) => this._overload_rules.call_signature_overload(signature),
									() => false,
								),
						),
				),
		);
	}

	/** Responsibilities: _explicit callable result reporting_. **/
	private append_return_rule(node: ts.SignatureDeclaration, append_rule: CallableRuleAppender): void {
		if (this.missing_return(node)) {
			append_rule(node, RULE_IDS.explicit_return_type);
		}
	}

	/** Responsibilities: _callable declaration analyzer initialization_. **/
	public constructor(overload_rules: TypeScriptOverloadRulesContract, typescript: TypeScriptModuleAdapterDependencies) {
		this._overload_rules = overload_rules;
		this._typescript = typescript;
		this._variable_return_kinds = new Set([ts.SyntaxKind.ArrowFunction, ts.SyntaxKind.FunctionExpression]);
		this._return_type_kinds = new Set([
			ts.SyntaxKind.FunctionDeclaration,
			ts.SyntaxKind.MethodDeclaration,
			ts.SyntaxKind.GetAccessor,
			ts.SyntaxKind.MethodSignature,
			ts.SyntaxKind.ArrowFunction,
			ts.SyntaxKind.FunctionExpression,
		]);
	}

	/** Responsibilities: _callable declaration rule collection_. **/
	public append(node: ts.Node, append_rule: CallableRuleAppender, stage_timer: LintStageTimerContract): void {
		stage_timer.measure("typescript-expression.declaration-rules", () => {
			if (this.overloaded_declaration(node)) {
				append_rule(node, OVERLOAD);
			}
			if (this._return_type_kinds.has(node.kind)) {
				this._typescript.callable_declaration.function_like(node).visit(
					(signature) => this.append_return_rule(signature, append_rule),
					() => undefined,
				);
			}
		});
	}
}
