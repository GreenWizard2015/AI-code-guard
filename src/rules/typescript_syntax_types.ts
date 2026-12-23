import type { RuleContextContract } from "src/linting/types";
import type {
	TypeScriptStaticExpressionScopeIndexContract,
	TypeScriptStoredBindAliasContract,
} from "src/parser/analysis/protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { ModuleNamespaceImportsContract } from "src/typescript_analysis_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _collaborator contract import lookup_. **/
export interface TypeScriptCollaboratorImportIndexContract {
	contract(local_contract_alias: string): string;
}

/** Responsibilities: _module API call context_. **/
export type ModuleApiCallQuery = {
	readonly node: ts.CallExpression;
	readonly context: RuleContextContract;
};

/** Responsibilities: _proxy callable diagnosis context_. **/
export type ProxyCallableQuery = {
	readonly node: ts.FunctionLikeDeclaration;
	readonly context: RuleContextContract;
	readonly rule_id: string;
};

/** Responsibilities: _proxy node diagnosis context_. **/
export type ProxyNodeQuery = {
	readonly node: ts.Node;
	readonly context: RuleContextContract;
};

/** Responsibilities: _adapter member matching_. **/
export type TypeScriptAdapterMemberQuery = {
	readonly owner: ts.ClassLikeDeclaration;
	readonly member_name: string;
};

/** Responsibilities: _runtime syntax dependency assembly_. **/
export type TypeScriptNodeRuntimeDependenciesOptions = {
	readonly declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	readonly stored_bind_aliases: TypeScriptStoredBindAliasContract;
	readonly expression_names: ExpressionNamesContract;
	readonly scope_index: TypeScriptStaticExpressionScopeIndexContract;
	readonly module_namespace_imports: ModuleNamespaceImportsContract;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};
