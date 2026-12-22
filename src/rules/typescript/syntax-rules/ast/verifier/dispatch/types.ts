import type { TypeScriptStoredBindAliasContract } from "src/parser/analysis/protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { ModuleNamespaceImportsContract } from "src/typescript_analysis_protocols";
import type { TypeScriptStaticExpressionScopeIndexContract } from "src/parser/analysis/protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _runtime AST rule-set dependencies_. **/
export type TypeScriptNodeRuntimeRuleSetOptions = {
	readonly declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	readonly stored_bind_aliases: TypeScriptStoredBindAliasContract;
	readonly expression_names: ExpressionNamesContract;
	readonly scope_index: TypeScriptStaticExpressionScopeIndexContract;
	readonly module_namespace_imports: ModuleNamespaceImportsContract;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

