import type { TypeScriptStaticExpressionBindingsContract } from "src/parser/typescript-aliases/protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type {
	TypeScriptAstExpressionAdapterDependencies,
	TypeScriptAstObjectLiteralFactoryAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptExpressionAliasesContract,
	TypeScriptObjectAliasDeclarationIndexContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _static expression value collection_. **/
export type TypeScriptStaticExpressionValueCollection<TNode extends ts.Node = ts.Node> = {
	readonly values: Map<string, string>;
	readonly node: TNode;
	readonly bindings: TypeScriptStaticExpressionBindingsContract;
};
/** Responsibilities: _static expression traversal values_. **/
export type TypeScriptStaticExpressionTraversal = {
	readonly values: Map<string, string>;
	readonly node: ts.Node;
	readonly root: ts.Node;
	readonly bindings: TypeScriptStaticExpressionBindingsContract;
};
/** Responsibilities: _static expression scope values_. **/
export type TypeScriptStaticExpressionScopeCollection = {
	readonly scope: ts.Node;
	readonly bindings: TypeScriptStaticExpressionBindingsContract;
};
/** Responsibilities: _static expression scope collections_. **/
export type TypeScriptStaticExpressionScopesCollection = {
	readonly scopes: readonly ts.Node[];
	readonly bindings: TypeScriptStaticExpressionBindingsContract;
};
/** Responsibilities: _static expression scope path_. **/
export type TypeScriptStaticExpressionScopePath = {
	readonly owner: ts.Node;
	readonly scopes: readonly ts.Node[];
};

/** Responsibilities: _static key alias dependencies_. **/
export type TypeScriptStaticKeyAliasesOptions = {
	readonly declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	readonly expression_names: ExpressionNamesContract;
	readonly expression_aliases: TypeScriptExpressionAliasesContract;
	readonly static_expression_values: StaticExpressionValuesContract;
	readonly object_literals: TypeScriptAstObjectLiteralFactoryAdapterProtocol;
	readonly expression_adapters: TypeScriptAstExpressionAdapterDependencies;
};
