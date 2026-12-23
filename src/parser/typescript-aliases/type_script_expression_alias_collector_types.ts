import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptExpressionAliasesContract,
	TypeScriptObjectAliasDeclarationIndexContract,
	TypeScriptObjectAliasesContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

export type DeclarationAliasRequest = {
	readonly aliases: Set<string>;
	readonly node: ts.VariableDeclaration;
	readonly object_aliases: TypeScriptObjectAliasesContract;
};

export type ScopeAliasRequest = {
	readonly aliases: Set<string>;
	readonly declarations: readonly ts.Node[];
	readonly scope: ts.Node;
	readonly object_aliases: TypeScriptObjectAliasesContract;
};

export type TypeScriptExpressionAliasCollectorDependencies = {
	readonly owner: TypeScriptExpressionAliasesContract;
	readonly declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	readonly member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
	readonly expression_names: ExpressionNamesContract;
	readonly expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	readonly typescript: TypeScriptModuleAdapterDependencies;
};
