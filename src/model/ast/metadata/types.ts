import type { TypeScriptDeclarationNameIndexContract } from "src/analysis_protocols";
import type { TypeScriptMetadataCollectionOptions } from "src/model/types";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { CallableCallReferenceVisitor } from "src/typescript_analysis_types";
import type {
	TypeScriptAstTraversalContract,
	TypeScriptExpressionAliasesContract,
} from "src/typescript_runtime_protocols";
import type { TypeScriptAstTraversalNode } from "src/typescript_runtime_types";
import type ts from "typescript";

/** Responsibilities: _TypeScript tree metadata traversal inputs_. **/
export type TypeScriptTreeMetadataCollectorOptions = {
	readonly source_file: ts.SourceFile;
	readonly require_aliases: TypeScriptExpressionAliasesContract;
	readonly declaration_names: TypeScriptDeclarationNameIndexContract;
	readonly traversal: TypeScriptAstTraversalContract;
	readonly registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _metadata node append request_. **/
export type TypeScriptMetadataNodeAppendRequest = {
	readonly node: ts.Node;
	readonly flags: number;
	readonly collection_options: TypeScriptMetadataCollectionOptions;
};

/** Responsibilities: _flagged metadata node append request_. **/
export type TypeScriptFlaggedMetadataNodeAppendRequest = {
	readonly traversal_node: TypeScriptAstTraversalNode;
	readonly on_reference: CallableCallReferenceVisitor;
	readonly collection_options: TypeScriptMetadataCollectionOptions;
};
