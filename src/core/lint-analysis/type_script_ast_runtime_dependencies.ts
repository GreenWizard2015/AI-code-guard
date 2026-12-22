import type {
	TypeScriptAstAliasDependencies,
	TypeScriptAstObserverDependencies,
	TypeScriptAstRuntimeDependenciesContract,
	TypeScriptAstSharedDependencies,
	TypeScriptAstValueDependencies,
} from "src/core/lint-analysis/types";
import { TypeScriptStoredAliasDeclarationIndex } from "src/model/ast/declarations/type_script_stored_alias_declaration_index";
import { TypeScriptStoredBindAlias } from "src/model/ast/declarations/type_script_stored_bind_alias";
import { ConstructorExpressionRules } from "src/parser/analysis/constructor_expression_rules";
import { ConstructorRules } from "src/parser/analysis/constructor_rules";
import { DeclarationPredicates } from "src/parser/analysis/declaration_predicates";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import { TypeScriptInstanceBindings } from "src/parser/references/identity/instances/type_script_instance_bindings";
import { TypeScriptInstanceBindingNames } from "src/parser/references/instance/instance-resolution/type_script_instance_binding_names";
import { TypeScriptCallReturnAnalysis } from "src/parser/type_script_call_return_analysis";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptStaticExpressionOperations } from "src/parser/type_script_static_expression_operations";
import { TypeScriptStaticExpressionValues } from "src/parser/type_script_static_expression_values";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import { TypeScriptStaticExpressionScopeIndex } from "src/parser/type_script_static_expression_scope_index";

/** Responsibilities: _observer dependencies_, _alias dependencies_, _value dependencies_. **/
export class TypeScriptAstRuntimeDependencies implements TypeScriptAstRuntimeDependenciesContract {
	private readonly _registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	private readonly _shared_dependencies: TypeScriptAstSharedDependencies;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _runtime dependency setup_. **/
	public constructor(
		registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract,
		shared_dependencies: TypeScriptAstSharedDependencies,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._registry_constructor = registry_constructor;
		this._shared_dependencies = shared_dependencies;
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _AST observer dependencies_. **/
	public observer_dependencies(): TypeScriptAstObserverDependencies {
		const registry_constructor = this._registry_constructor;
		return {
			declaration_index: this._shared_dependencies.declaration_index,
			node_dispatcher: new registry_constructor<void>(),
			ownership_node_dispatcher: new registry_constructor<void>(),
			registry_constructor,
		};
	}

	/** Responsibilities: _AST alias dependencies_. **/
	public alias_dependencies(): TypeScriptAstAliasDependencies {
		return {
			stored_bind_aliases: new TypeScriptStoredBindAlias(
				new TypeScriptStoredAliasDeclarationIndex({
					expressions: this._ast_adapters.expressions,
					declarations: this._ast_adapters.declarations,
					traversal: this._ast_adapters.compiler.traversal,
				}),
				this._ast_adapters,
			),
			expression_names: this._shared_dependencies.expression_names,
			expression_aliases: this._shared_dependencies.expression_aliases,
			require_aliases: new TypeScriptExpressionAliases(
				"require",
				this._shared_dependencies.declaration_index,
				this._shared_dependencies.expression_names,
				this._ast_adapters.expressions,
			),
			declaration_index: this._shared_dependencies.declaration_index,
		};
	}

	/** Responsibilities: _AST value dependencies_. **/
	public value_dependencies(): TypeScriptAstValueDependencies {
		const expression_rules = new ConstructorExpressionRules(this._ast_adapters);
		const constructor_rules = new ConstructorRules(this._ast_adapters, expression_rules);
		return {
			static_expression_values: new TypeScriptStaticExpressionValues(
				new TypeScriptStaticExpressionOperations(
					this._shared_dependencies.expression_names,
					this._ast_adapters.expressions,
				),
				new TypeScriptStaticExpressionScopeIndex(this._ast_adapters.typescript),
				this._shared_dependencies.expression_names,
				this._shared_dependencies.expression_aliases,
				this._shared_dependencies.declaration_index,
			),
			call_return_analysis: new TypeScriptCallReturnAnalysis(this._ast_adapters),
			declaration_predicates: new DeclarationPredicates(constructor_rules, expression_rules, this._ast_adapters),
			declaration_names: new TypeScriptInstanceBindingNames(this._ast_adapters),
			instance_bindings: new TypeScriptInstanceBindings(),
		};
	}
}
