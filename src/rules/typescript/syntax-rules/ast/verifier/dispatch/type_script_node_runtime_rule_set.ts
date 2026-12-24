import type { ASTSourceRuleContract, ASTVerifierRegistrationContract } from "src/ast_verifier_protocols";
import type { RuleContract } from "src/reporting_protocols";
import { TypeScriptApiAliases } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/type_script_api_aliases";
import { TypeScriptContextNodeVerifier } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/type_script_context_node_verifier";
import { TypeScriptSyntaxNodeVerifier } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/type_script_syntax_node_verifier";
import type { TypeScriptRuntimeRegistrationsContract } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/protocols";
import { TypeScriptNodeRuntimeDependencies } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/type_script_node_runtime_dependencies";
import { TypeScriptRuntimePolicyDependencies } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/type_script_runtime_policy_dependencies";
import type { TypeScriptNodeRuntimeRuleSetOptions } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/types";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _runtime AST rules_, _runtime verifier registration_. **/
export class TypeScriptNodeRuntimeRuleSet implements TypeScriptRuntimeRegistrationsContract {
	private readonly _dependencies: TypeScriptNodeRuntimeDependencies;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _policy_dependencies: TypeScriptRuntimePolicyDependencies;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _runtime node rule initialization_. **/
	public constructor(options: TypeScriptNodeRuntimeRuleSetOptions) {
		this._dependencies = new TypeScriptNodeRuntimeDependencies({
			declaration_index: options.declaration_index,
			stored_bind_aliases: options.stored_bind_aliases,
			expression_names: options.expression_names,
			scope_index: options.scope_index,
			module_namespace_imports: options.module_namespace_imports,
			ast_adapters: options.ast_adapters,
		});
		this._expression_names = options.expression_names;
		this._ast_adapters = options.ast_adapters;
		this._policy_dependencies = new TypeScriptRuntimePolicyDependencies(
			options.declaration_index,
			options.expression_names,
			options.scope_index,
			options.module_namespace_imports,
			options.ast_adapters,
		);
	}

	/** Responsibilities: _syntax node rule assembly_. **/
	public syntax_verifier(type_guard_rule: RuleContract, bind_rule: RuleContract): ASTSourceRuleContract {
		return new TypeScriptSyntaxNodeVerifier(
			{
				runtime_rules: {
					platform_api: this._dependencies.platform_api(),
					this_aliases: this._dependencies.this_aliases(),
					call_expression_inspector: this._dependencies.call_expression_inspector(),
					test_node_rules: this._policy_dependencies.test_node_rules(),
					dynamic_runtime_usage: this._policy_dependencies.dynamic_runtime_usage(),
					proxy_rules: this._policy_dependencies.proxy_rules(),
				},
				type_guard_rule,
				bind_rule,
				call_expression_inspector: this._dependencies.call_expression_inspector(),
				expression_names: this._expression_names,
				ast_adapters: this._ast_adapters,
			},
			new TypeScriptApiAliases(),
		);
	}

	/** Responsibilities: _context rule registration_. **/
	public register_context_rules(registry: ASTVerifierRegistrationContract): void {
		registry.register(new TypeScriptContextNodeVerifier(this._policy_dependencies.proxy_rules(), this._ast_adapters), [
			ts.SyntaxKind.MethodDeclaration,
			ts.SyntaxKind.FunctionDeclaration,
			ts.SyntaxKind.ArrowFunction,
			ts.SyntaxKind.FunctionExpression,
			ts.SyntaxKind.TupleType,
			ts.SyntaxKind.CallExpression,
			ts.SyntaxKind.Identifier,
		]);
	}

	/** Responsibilities: _runtime rule registration_. **/
	public register_runtime_rules(registry: ASTVerifierRegistrationContract): void {
		registry.register(this._policy_dependencies.dynamic_runtime_usage(), [
			ts.SyntaxKind.CallExpression,
			ts.SyntaxKind.NewExpression,
			ts.SyntaxKind.PropertyAccessExpression,
			ts.SyntaxKind.ElementAccessExpression,
		]);
	}
}
