import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

export type TypeScriptAliasDeclarationAdapters = {
	readonly callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	readonly members: TypeScriptAstMemberDeclarationAdapterProtocol;
	readonly named: TypeScriptAstNamedDeclarationAdapterProtocol;
};

export type TypeScriptAliasExpressionAdapters = {
	readonly shape: TypeScriptAstExpressionShapeAdapterProtocol;
};

export type TypeScriptAliasAstAdapters = {
	readonly declarations: TypeScriptAliasDeclarationAdapters;
	readonly expressions: TypeScriptAliasExpressionAdapters;
	readonly traversal: TypeScriptAstTraversalAdapterProtocol;
	readonly type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
};

export type TypeScriptAliasPairOptions = {
	readonly property_kinds: ReadonlySet<ts.SyntaxKind>;
	readonly adapters: TypeScriptAliasAstAdapters;
};
