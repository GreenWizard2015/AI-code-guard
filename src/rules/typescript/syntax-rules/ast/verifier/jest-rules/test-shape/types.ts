import type {
	TypeScriptAstDeclarationAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
	TypeScriptAstStatementAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";

export type JestTestShapeAstAdapters = {
	readonly declarations: TypeScriptAstDeclarationAdapterDependencies;
	readonly expressions: TypeScriptAstExpressionAdapterDependencies;
	readonly statements: TypeScriptAstStatementAdapterDependencies;
};

export type JestTestSizeAstAdapters = {
	readonly statements: TypeScriptAstStatementAdapterDependencies;
};

