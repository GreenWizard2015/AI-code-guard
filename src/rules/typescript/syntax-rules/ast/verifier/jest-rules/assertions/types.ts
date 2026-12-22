import type {
	TypeScriptAstDeclarationAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
	TypeScriptAstStatementAdapterDependencies,
	TypeScriptAstTraversalAdapterProtocol,
	TypeScriptCompilerSemanticsAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _Jest assertion AST adapters_. **/
export type JestAssertionAstAdapterDependencies = {
	readonly expressions: TypeScriptAstExpressionAdapterDependencies;
	readonly declarations: TypeScriptAstDeclarationAdapterDependencies;
	readonly statements: TypeScriptAstStatementAdapterDependencies;
	readonly traversal: TypeScriptAstTraversalAdapterProtocol;
};

/** Responsibilities: _Jest type-check adapters_. **/
export type JestTypeCheckAstAdapterDependencies = {
	readonly expressions: TypeScriptAstExpressionAdapterDependencies;
	readonly traversal: TypeScriptAstTraversalAdapterProtocol;
};

/** Responsibilities: _Jest exception flag adapters_. **/
export type JestExceptionFlagAstAdapterDependencies = {
	readonly expressions: TypeScriptAstExpressionAdapterDependencies;
	readonly declarations: TypeScriptAstDeclarationAdapterDependencies;
	readonly statements: TypeScriptAstStatementAdapterDependencies;
	readonly traversal: TypeScriptAstTraversalAdapterProtocol;
	readonly compiler_semantics: TypeScriptCompilerSemanticsAdapterProtocol;
};

/** Responsibilities: _Jest assertion shape adapters_. **/
export type JestAssertionShapeAstAdapterDependencies = {
	readonly expressions: TypeScriptAstExpressionAdapterDependencies;
};
