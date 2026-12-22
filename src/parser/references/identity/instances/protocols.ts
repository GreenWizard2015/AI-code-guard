import type { TypeScriptInstanceStoreContract, TypeScriptPropertyStateContract } from "src/model/protocols";
import type { TypeScriptAstNodeObserverRegistryContract } from "src/parser/analysis/protocols";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { InstanceAliasResolversContract } from "src/types";
import type { TypeScriptCallReturnAnalysisContract } from "src/typescript_analysis_protocols";
import type { TypeScriptReferenceBindingContract } from "src/typescript_analysis_protocols";
import type { TypeScriptObjectPropertyCollectorContract } from "src/typescript_runtime_protocols";
import type { TypeScriptAstTraversalContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _instance alias shared resolution options_. **/
export type TypeScriptInstanceAliasSharedOptions = {
	readonly source_file: ts.SourceFile;
	readonly instances: TypeScriptInstanceStoreContract;
	readonly properties: TypeScriptPropertyStateContract;
	readonly resolvers: InstanceAliasResolversContract;
	readonly call_return_analysis: TypeScriptCallReturnAnalysisContract;
	readonly expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	readonly member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
};

/** Responsibilities: _instance alias collection inputs_. **/
export type TypeScriptInstanceAliasCollectorOptions = {
	readonly shared: TypeScriptInstanceAliasSharedOptions;
	readonly traversal: TypeScriptAstTraversalContract;
	readonly aliases: Map<string, string>;
	readonly type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
	readonly node_dispatcher: TypeScriptAstNodeObserverRegistryContract<void>;
};

/** Responsibilities: _single variable alias input_, _alias resolution services_. **/
export type TypeScriptVariableInstanceAliasOptions = {
	readonly shared: TypeScriptInstanceAliasSharedOptions;
	readonly node: ts.VariableDeclaration;
	readonly owner: string;
	readonly object_properties: TypeScriptObjectPropertyCollectorContract;
	readonly reference_helpers: TypeScriptReferenceBindingContract;
};
