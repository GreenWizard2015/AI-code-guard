import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _runtime patch AST classification dependencies_. **/
export type RuntimePatchingAstAdapterDependencies = {
	readonly typescript: TypeScriptModuleAdapterDependencies;
	readonly declarations: RuntimePatchingDeclarationAdapters;
	readonly expressions: RuntimePatchingExpressionAdapters;
};

/** Responsibilities: _runtime patch declaration adapters_. **/
export type RuntimePatchingDeclarationAdapters = {
	readonly callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	readonly members: TypeScriptAstMemberDeclarationAdapterProtocol;
};

/** Responsibilities: _runtime patch expression adapters_. **/
export type RuntimePatchingExpressionAdapters = {
	readonly shape: TypeScriptAstExpressionShapeAdapterProtocol;
};

/** Responsibilities: _callable patch classification_. **/
export interface RuntimePatchAliasIndexContract {
	collect(): void;
	patch_call(call: ts.CallExpression): boolean;
	function_assignment(expression: ts.BinaryExpression): boolean;
}

/** Responsibilities: _transitive variable alias lookup_. **/
export interface RuntimePatchAliasClosureContract {
	aliases_by_target(): Map<string, string[]>;
	append_reachable_aliases(names: Set<string>, aliases_by_target: ReadonlyMap<string, readonly string[]>): void;
}

/** Responsibilities: _callable patch alias lookup_. **/
export interface RuntimePatchCallableAliasesContract {
	collect(): void;
	callable_replacement(expression: ts.Expression): boolean;
}

/** Responsibilities: _framework method alias lookup_. **/
export interface RuntimePatchMethodAliasesContract {
	collect(): void;
	framework_patch(call: ts.CallExpression): boolean;
}

/** Responsibilities: _framework alias resolution_. **/
export interface RuntimePatchFrameworkAliasesContract {
	methods(): ReadonlySet<string>;
	expression_matches(expression: ts.Expression, node: ts.Node): boolean;
}

/** Responsibilities: _framework alias registry_. **/
export type RuntimePatchFrameworkAliasIndex = Map<string, RuntimePatchFrameworkAliasesContract>;

/** Responsibilities: _source scoped patch alias indexes_. **/
export type RuntimePatchAliases = WeakMap<ts.SourceFile, RuntimePatchAliasIndexContract>;

/** Responsibilities: _callable alias name collection_. **/
export type CallableNameSet = Set<string>;

/** Responsibilities: _AST expression lexical context_. **/
export type RuntimePatchExpressionContext = {
	readonly expression: ts.Expression;
	readonly scope: ts.Node;
};

/** Responsibilities: _constructor field analysis configuration_. **/
export type RuntimePatchConstructorFieldAnalysisOptions = {
	ast_adapters: RuntimePatchingAstAdapterDependencies;
};

/** Responsibilities: _runtime patch alias index configuration_. **/
export type RuntimePatchAliasIndexOptions = {
	source: ts.SourceFile;
	declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	expression_names: ExpressionNamesContract;
	ast_adapters: RuntimePatchingAstAdapterDependencies;
	expressions: TypeScriptAstExpressionAdapterDependencies;
};
