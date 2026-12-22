import type { SourceFileResolverContract } from "src/core/project-source/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionLiteralAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptInstanceFilesContract, TypeScriptReferenceFileIndexContract } from "src/model/protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import type { TypeScriptInheritedMethodsContract } from "src/type_script_reference_protocols";
import type ts from "typescript";

export type TypeScriptReferenceImportStateOptions = {
	readonly source_file: ts.SourceFile;
	readonly project_root: string;
	readonly source_files: SourceFileResolverContract;
	readonly source_io: ProjectSourceIOContract;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly module_bindings: ModuleBindingAdapterProtocol;
	readonly import_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

export type TypeScriptExpressionOwnerRequest = {
	readonly base_expression: ts.Expression;
};

export type TypeScriptMethodReferenceFilesOptions = {
	readonly source_file: ts.SourceFile;
	readonly module_exports: TypeScriptModuleExportsContract;
	readonly instance_files: TypeScriptInstanceFilesContract;
	readonly file_index: TypeScriptReferenceFileIndexContract;
	readonly property_identity: TypeScriptPropertyReferenceIdentityContract;
	readonly inherited_methods: TypeScriptInheritedMethodsContract;
	readonly expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
};

/** Responsibilities: _property reference file lookup_. **/
export interface TypeScriptPropertyReferenceIdentityContract {
	property_receiver_file(access: ts.PropertyAccessExpression): string;
}
