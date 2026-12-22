import type { ASTSourceRuleContract, ASTVerifierRegistrationContract } from "src/ast_verifier_protocols";
import { RULE_IDS as LINT_RULE_IDS } from "src/linting/constants";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import { TypeScriptClassMemberRegistrations } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/core/type_script_class_member_registrations";
import { TypeScriptTypeNodeRegistrations } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/core/type_script_type_node_registrations";
import type { TypeScriptRuntimeRegistrationsContract } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/protocols";
import { TypeScriptAssertionListSize } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/type_script_assertion_list_size";
import { TypeScriptRuntimeValueRegistrations } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/type_script_runtime_value_registrations";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import { TypeScriptMixedModuleRule } from "src/type_script_mixed_module_rule";
import type { TypeScriptVariableDeclarationIndexContract } from "src/typescript_analysis_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _core verifier setup_, _AST node registration_. **/
export class TypeScriptCoreAstRegistrations {
	private readonly _declarations: TypeScriptVariableDeclarationIndexContract;
	private readonly _aliases: TypeScriptObjectAliasDeclarationIndexContract;
	private readonly _runtime_rules: TypeScriptRuntimeRegistrationsContract;
	private readonly _registry: ASTVerifierRegistrationContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _syntax declaration registration_. **/
	private register_syntax_declarations(syntax_rules: ASTSourceRuleContract): void {
		this._registry.register(syntax_rules, [
			ts.SyntaxKind.InterfaceDeclaration,
			ts.SyntaxKind.GetAccessor,
			ts.SyntaxKind.SetAccessor,
			ts.SyntaxKind.Constructor,
			ts.SyntaxKind.MethodDeclaration,
			ts.SyntaxKind.FunctionDeclaration,
			ts.SyntaxKind.ArrowFunction,
			ts.SyntaxKind.FunctionExpression,
			ts.SyntaxKind.MethodSignature,
			ts.SyntaxKind.CallSignature,
			ts.SyntaxKind.FunctionType,
			ts.SyntaxKind.JSDocSignature,
			ts.SyntaxKind.ConstructSignature,
			ts.SyntaxKind.JSDocFunctionType,
			ts.SyntaxKind.ConstructorType,
			ts.SyntaxKind.SourceFile,
		]);
	}

	/** Responsibilities: _syntax expression node registration_. **/
	private register_syntax_expressions(syntax_rules: ASTSourceRuleContract): void {
		this._registry.register(syntax_rules, [
			ts.SyntaxKind.BinaryExpression,
			ts.SyntaxKind.CallExpression,
			ts.SyntaxKind.NewExpression,
			ts.SyntaxKind.PropertyAccessExpression,
			ts.SyntaxKind.ElementAccessExpression,
		]);
	}

	/** Responsibilities: _core verifier initialization_. **/
	public constructor(
		registry: ASTVerifierRegistrationContract,
		declarations: TypeScriptVariableDeclarationIndexContract,
		aliases: TypeScriptObjectAliasDeclarationIndexContract,
		runtime_rules: TypeScriptRuntimeRegistrationsContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._registry = registry;
		this._declarations = declarations;
		this._aliases = aliases;
		this._runtime_rules = runtime_rules;
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _syntax node registrations_. **/
	public register_syntax(): void {
		const syntax_rules = this._runtime_rules.syntax_verifier(
			new DiagnosticRule(LINT_RULE_IDS.typescript_type_guard),
			new DiagnosticRule(LINT_RULE_IDS.typescript_bind),
		);
		this.register_syntax_declarations(syntax_rules);
		this._registry.register(
			new TypeScriptMixedModuleRule(new DiagnosticRule(LINT_RULE_IDS.mixed_module), this._ast_adapters.typescript),
			[ts.SyntaxKind.SourceFile],
		);
		this.register_syntax_expressions(syntax_rules);
		const class_members = new TypeScriptClassMemberRegistrations(
			this._registry,
			this._declarations,
			this._aliases,
			this._ast_adapters,
		);
		class_members.register();
		this._runtime_rules.register_context_rules(this._registry);
	}

	/** Responsibilities: _runtime node registrations_. **/
	public register_runtime(): void {
		this._runtime_rules.register_runtime_rules(this._registry);
		const runtime_values = new TypeScriptRuntimeValueRegistrations(this._registry, this._aliases, this._ast_adapters);
		runtime_values.register();
		this._registry.register(new TypeScriptAssertionListSize(this._ast_adapters), [
			ts.SyntaxKind.ArrayLiteralExpression,
		]);
	}

	/** Responsibilities: _core AST registration sequence_. **/
	public register_all(): void {
		this.register_syntax();
		const type_nodes = new TypeScriptTypeNodeRegistrations(
			this._registry,
			this._declarations,
			this._aliases,
			this._ast_adapters,
		);
		type_nodes.register_type_nodes();
		type_nodes.register_dictionary_returns();
		this.register_runtime();
	}
}
