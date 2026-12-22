import type { TypeScriptStaticObjectValuesContract } from "src/parser/types";
import type { StaticObjectBindingContext } from "src/parser/typescript-aliases/protocols";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { StaticExpressionOperationsContract, StaticExpressionValuesContract } from "src/shared_services_protocols";
import type {
	TypeScriptAstDeclarationAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
	TypeScriptAstObjectLiteralFactoryAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptExpressionAliasesContract,
	TypeScriptObjectAliasDeclarationIndexContract,
	TypeScriptStaticObjectArgumentsContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

export type TypeScriptStaticExpressionValueEvaluatorOptions = {
	readonly values: ReadonlyMap<string, string>;
	readonly operations: StaticExpressionOperationsContract;
	readonly literal_kinds: ReadonlySet<ts.SyntaxKind>;
	readonly expression_names: ExpressionNamesContract;
	readonly expression_adapters: TypeScriptAstExpressionAdapterDependencies;
};

export type TypeScriptStaticObjectSourcesOptions = {
	readonly arguments_source: TypeScriptStaticObjectArgumentsContract;
	readonly declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	readonly expression_names: ExpressionNamesContract;
	readonly expression_aliases: TypeScriptExpressionAliasesContract;
	readonly static_values: StaticExpressionValuesContract;
	readonly object_literals: TypeScriptAstObjectLiteralFactoryAdapterProtocol;
	readonly expression_adapters: TypeScriptAstExpressionAdapterDependencies;
};

export type TypeScriptStaticObjectBindingsOptions = {
	readonly declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	readonly expression_names: ExpressionNamesContract;
	readonly expression_aliases: TypeScriptExpressionAliasesContract;
	readonly object_values: TypeScriptStaticObjectValuesContract;
	readonly static_expression_values: StaticExpressionValuesContract;
	readonly object_literals: TypeScriptAstObjectLiteralFactoryAdapterProtocol;
	readonly expression_adapters: TypeScriptAstExpressionAdapterDependencies;
};

export type TypeScriptStaticObjectPropertiesOptions = {
	readonly context: StaticObjectBindingContext;
	readonly expression_names: ExpressionNamesContract;
	readonly expression_aliases: TypeScriptExpressionAliasesContract;
	readonly value_resolver: TypeScriptStaticObjectValuesContract;
	readonly static_values: StaticExpressionValuesContract;
	readonly object_literals: TypeScriptAstObjectLiteralFactoryAdapterProtocol;
	readonly expression_adapters: TypeScriptAstExpressionAdapterDependencies;
};

export type TypeScriptStaticKeyStateOptions = {
	readonly scope: ts.Node;
	readonly declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	readonly expression_names: ExpressionNamesContract;
	readonly expression_aliases: TypeScriptExpressionAliasesContract;
	readonly static_expression_values: StaticExpressionValuesContract;
	readonly object_literals: TypeScriptAstObjectLiteralFactoryAdapterProtocol;
	readonly expression_adapters: TypeScriptAstExpressionAdapterDependencies;
};

export type TypeScriptTypedCallableBindingsAdapters = {
	expressions: TypeScriptAstExpressionAdapterDependencies;
	declarations: TypeScriptAstDeclarationAdapterDependencies;
	type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
};
