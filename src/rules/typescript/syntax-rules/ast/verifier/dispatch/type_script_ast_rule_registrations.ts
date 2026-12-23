import type { ASTSourceRuleContract, ASTVerifierRegistrationContract } from "src/ast_verifier_protocols";
import { TypeScriptVariableDeclarationIndex } from "src/linting/type_script_variable_declaration_index";
import { TypeScriptStoredAliasDeclarationIndex } from "src/model/ast/declarations/type_script_stored_alias_declaration_index";
import { TypeScriptStoredBindAlias } from "src/model/ast/declarations/type_script_stored_bind_alias";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptStaticExpressionScopeIndex } from "src/parser/type_script_static_expression_scope_index";
import { TypeScriptObjectAliasDeclarationIndex } from "src/parser/typescript-aliases/type_script_object_alias_declaration_index";
import { ModuleNamespaceImports } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/module_namespace_imports";
import type { TypeScriptRuntimeRegistrationsContract } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/protocols";
import { TypeScriptBehaviorAstRegistrations } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/type_script_behavior_ast_registrations";
import { TypeScriptCoreAstRegistrations } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/type_script_core_ast_registrations";
import { TypeScriptMetricAstRegistrations } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/type_script_metric_ast_registrations";
import { TypeScriptProjectAstRegistrations } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/type_script_project_ast_registrations";
import { TypeScriptNodeRuntimeRuleSet } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/type_script_node_runtime_rule_set";
import type { TypeScriptNodeRuntimeRuleSetOptions } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _core rule composition_, _policy rule registration_. **/
export class TypeScriptAstRuleRegistrations {
	private readonly _registry: ASTVerifierRegistrationContract;
	private readonly _registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	private readonly _array_state_rules: ASTSourceRuleContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _runtime rule composition_. **/
	private runtime_rules(
		alias_index: TypeScriptObjectAliasDeclarationIndexContract,
	): TypeScriptRuntimeRegistrationsContract {
		return new TypeScriptNodeRuntimeRuleSet({
			declaration_index: alias_index,
			stored_bind_aliases: new TypeScriptStoredBindAlias(
				new TypeScriptStoredAliasDeclarationIndex({
					expressions: this._ast_adapters.expressions,
					declarations: this._ast_adapters.declarations,
					traversal: this._ast_adapters.compiler.traversal,
				}),
				this._ast_adapters,
			),
			expression_names: new TypeScriptExpressionNames(),
			scope_index: new TypeScriptStaticExpressionScopeIndex(this._ast_adapters.typescript),
			module_namespace_imports: new ModuleNamespaceImports(this._ast_adapters.typescript),
			ast_adapters: this._ast_adapters,
		} satisfies TypeScriptNodeRuntimeRuleSetOptions);
	}

	/** Responsibilities: _registry rule destinations_. **/
	public constructor(
		registry: ASTVerifierRegistrationContract,
		registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract,
		array_state_rules: ASTSourceRuleContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
		path_adapter: NodePathAdapterProtocol,
	) {
		this._registry = registry;
		this._registry_constructor = registry_constructor;
		this._array_state_rules = array_state_rules;
		this._ast_adapters = ast_adapters;
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _core rule registration_. **/
	public register_core_rules(): void {
		const declaration_index = new TypeScriptVariableDeclarationIndex(this._ast_adapters);
		const alias_index = new TypeScriptObjectAliasDeclarationIndex(this._ast_adapters);
		const core_registrations = new TypeScriptCoreAstRegistrations(
			this._registry,
			declaration_index,
			alias_index,
			this.runtime_rules(alias_index),
			this._ast_adapters,
		);
		core_registrations.register_all();
	}

	/** Responsibilities: _policy rule registration_. **/
	public register_policy_rules(): void {
		const behavior_registrations = new TypeScriptBehaviorAstRegistrations(this._registry, this._ast_adapters);
		const metric_registrations = new TypeScriptMetricAstRegistrations(this._registry, this._ast_adapters);
		const project_registrations = new TypeScriptProjectAstRegistrations(
			this._registry,
			this._registry_constructor,
			this._ast_adapters,
			this._path_adapter,
		);
		behavior_registrations.register_all();
		metric_registrations.register_all();
		project_registrations.register_all();
		this._registry.register(this._array_state_rules, [
			ts.SyntaxKind.CallExpression,
			ts.SyntaxKind.ElementAccessExpression,
			ts.SyntaxKind.VariableDeclaration,
			ts.SyntaxKind.IfStatement,
		]);
	}
}
