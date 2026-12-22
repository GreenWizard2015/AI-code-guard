import type { ProxyRulesContract } from "src/analysis_protocols";
import type { TypeScriptStaticExpressionScopeIndexContract } from "src/parser/analysis/protocols";
import { ProxyCall } from "src/rules/typescript/syntax-rules/callables/proxies/proxy_call";
import { ProxyRules } from "src/rules/typescript/syntax-rules/callables/proxies/proxy_rules";
import { DynamicRuntimeUsage } from "src/rules/typescript/syntax-rules/runtime/dynamic-members/dynamic_runtime_usage";
import { TypeScriptTestNodeRules } from "src/rules/typescript/syntax-rules/runtime/type_script_test_node_rules";
import type { DynamicRuntimeUsageContract, ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptRuntimePolicyDependenciesContract } from "src/runtime_protocols";
import type { TypeScriptRuntimePolicyDependencyState } from "src/runtime_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { ModuleNamespaceImportsContract } from "src/typescript_analysis_protocols";
import type {
	TypeScriptObjectAliasDeclarationIndexContract,
	TypeScriptTestNodeRulesContract,
} from "src/typescript_runtime_protocols";

/** Responsibilities: _runtime policy dependencies_, _proxy policy rules_. **/
export class TypeScriptRuntimePolicyDependencies implements TypeScriptRuntimePolicyDependenciesContract {
	private readonly _state: TypeScriptRuntimePolicyDependencyState;

	/** Responsibilities: _runtime policy dependency initialization_. **/
	public constructor(
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_names: ExpressionNamesContract,
		scope_index: TypeScriptStaticExpressionScopeIndexContract,
		module_namespace_imports: ModuleNamespaceImportsContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		const proxy_call = new ProxyCall(expression_names, ast_adapters);
		const proxy_rules = new ProxyRules(
			proxy_call,
			declaration_index,
			expression_names,
			module_namespace_imports,
			ast_adapters,
		);
		const test_node_rules = new TypeScriptTestNodeRules(declaration_index, expression_names, scope_index, ast_adapters);
		const dynamic_runtime_usage = new DynamicRuntimeUsage(
			declaration_index,
			expression_names,
			scope_index,
			ast_adapters,
		);
		this._state = { test_node_rules, dynamic_runtime_usage, proxy_rules };
	}

	/** Responsibilities: _runtime test-node rule access_. **/
	public test_node_rules(): TypeScriptTestNodeRulesContract {
		return this._state.test_node_rules;
	}

	/** Responsibilities: _dynamic runtime usage access_. **/
	public dynamic_runtime_usage(): DynamicRuntimeUsageContract {
		return this._state.dynamic_runtime_usage;
	}

	/** Responsibilities: _proxy policy rule access_. **/
	public proxy_rules(): ProxyRulesContract {
		return this._state.proxy_rules;
	}
}
