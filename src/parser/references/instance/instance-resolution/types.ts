import type { TypeScriptInstanceFileScopeContract } from "src/model/protocols";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _instance declaration categories_. **/
export type TypeScriptDeclarationCategory = "binding" | "property" | "other";

export type TypeScriptInstanceFileExpressionAdapters = {
	readonly shape: TypeScriptAstExpressionShapeAdapterProtocol;
	readonly wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
};

export type TypeScriptInstanceFileDeclarationAdapters = {
	readonly members: TypeScriptAstMemberDeclarationAdapterProtocol;
};

export type TypeScriptInstanceFileIdentityAdapters = {
	readonly expressions: TypeScriptInstanceFileExpressionAdapters;
	readonly declarations: TypeScriptInstanceFileDeclarationAdapters;
	readonly type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
};

/** Responsibilities: _instance declaration scope ownership_. **/
export interface TypeScriptInstanceFileCollectionOwnerContract {
	scope_files(scope_node: ts.Node): TypeScriptInstanceFileScopeContract;
}
