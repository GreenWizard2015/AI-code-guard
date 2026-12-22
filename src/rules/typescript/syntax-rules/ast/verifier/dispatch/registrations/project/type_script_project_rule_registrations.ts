import type { ASTVerifierRegistrationContract } from "src/ast_verifier_protocols";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import { TypeScriptProjectSharedParameterRules } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/project/type_script_project_shared_parameter_rules";
import { TypeScriptProjectUnusedSymbols } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/project/type_script_project_unused_symbols";
import { TypeScriptProjectCallableUsageRules } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/type_script_project_callable_usage_rules";
import { TypeScriptProjectClassFieldRules } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/type_script_project_class_field_rules";
import { TypeScriptProjectCompositionRules } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/type_script_project_composition_rules";
import { TypeScriptProjectRuleCache } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/type_script_project_rule_cache";
import { TypeScriptProjectRuleResultCache } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/type_script_project_rule_result_cache";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _project rule registration_, _project rule composition_. **/
export class TypeScriptProjectRuleRegistrations {
	private readonly _registry: ASTVerifierRegistrationContract;
	private readonly _registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _project rule registration initialization_. **/
	public constructor(
		registry: ASTVerifierRegistrationContract,
		registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._registry = registry;
		this._registry_constructor = registry_constructor;
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _unused symbol rule registration_. **/
	public register_unused_symbols(): void {
		const source_file = [ts.SyntaxKind.SourceFile];
		this._registry.register(
			new TypeScriptProjectUnusedSymbols(
				new TypeScriptProjectRuleCache(new TypeScriptProjectRuleResultCache()),
				this._registry_constructor,
				{
					declarations: this._ast_adapters.declarations,
					expressions: this._ast_adapters.expressions,
					module_bindings: this._ast_adapters.module_analysis.module_bindings,
					type_nodes: this._ast_adapters.module_analysis.type_nodes,
				},
			),
			source_file,
		);
	}

	/** Responsibilities: _project composition rule registration_. **/
	public register_composition(): void {
		const source_file = [ts.SyntaxKind.SourceFile];
		this._registry.register(
			new TypeScriptProjectCompositionRules(
				new TypeScriptProjectRuleCache(new TypeScriptProjectRuleResultCache()),
				this._ast_adapters.declarations.named,
				this._ast_adapters,
			),
			source_file,
		);
	}

	/** Responsibilities: _callable usage policy_. **/
	public register_callable_usage(): void {
		const source_file = [ts.SyntaxKind.SourceFile];
		this._registry.register(
			new TypeScriptProjectCallableUsageRules(
				new TypeScriptProjectRuleCache(new TypeScriptProjectRuleResultCache()),
				this._ast_adapters.declarations.named,
			),
			source_file,
		);
	}

	/** Responsibilities: _shared parameter policy_. **/
	public register_shared_parameters(): void {
		const source_file = [ts.SyntaxKind.SourceFile];
		this._registry.register(
			new TypeScriptProjectSharedParameterRules(
				new TypeScriptProjectRuleCache(new TypeScriptProjectRuleResultCache()),
				this._ast_adapters,
			),
			source_file,
		);
	}

	/** Responsibilities: _project-wide rule registration_. **/
	public register(): void {
		const source_file = [ts.SyntaxKind.SourceFile];
		this._registry.register(
			new TypeScriptProjectClassFieldRules(
				new TypeScriptProjectRuleResultCache(),
				this._ast_adapters.declarations.named,
				this._ast_adapters,
			),
			source_file,
		);
		this.register_unused_symbols();
		this.register_composition();
		this.register_callable_usage();
		this.register_shared_parameters();
	}
}
