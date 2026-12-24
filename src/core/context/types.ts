import type { SourceFileMapResolverCacheContract } from "src/core/project-source/types";
import type { IOContract } from "src/io/protocols";
import type { NodeCryptoAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeUniqueTokenAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeRuntimeAdapterProtocol } from "src/node_adapter_protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import type { LintFileNameContract, TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { ProjectAnalysisIdentityContract } from "src/runtime_protocols";
import type { ContextSourceRecordOptions, ContextSourceRecordsOptions, LintSourceRecordData } from "src/source_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { LintRunStatistics, NormalizedAstFile } from "src/types";

/** Responsibilities: _source record collection_. **/
export interface ContextSourceRecordSetContract {
	source_records(options: ContextSourceRecordsOptions): LintSourceRecordData[];
	statistics(files: readonly string[], typescript_parses: number): LintRunStatistics;
}

/** Responsibilities: _project context module API boundaries_. **/
export type ProjectContextAdapters = {
	readonly node_crypto_adapter: NodeCryptoAdapterProtocol;
	readonly unique_token_adapter: NodeUniqueTokenAdapterProtocol;
	readonly node_path_adapter: NodePathAdapterProtocol;
	readonly node_runtime_adapter: NodeRuntimeAdapterProtocol;
	readonly typescript_ast_adapters: TypeScriptAstAdapterDependencies;
	readonly traversal_adapter: TypeScriptAstTraversalAdapterProtocol;
};

/** Responsibilities: _Python source record inputs_. **/
export type PythonSourceRecordOptions = {
	options: ContextSourceRecordOptions;
	relative_path: string;
	file_name: LintFileNameContract;
	python_ast: NormalizedAstFile;
};

/** Responsibilities: _source-record cache and TypeScript registry dependencies_. **/
export type ContextSourceRecordSetOptions = {
	node_runtime_adapter: NodeRuntimeAdapterProtocol;
	analysis_identity: ProjectAnalysisIdentityContract;
	file_io: IOContract;
	project_context_adapters: ProjectContextAdapters;
	type_node_adapter: TypeScriptAstTypeNodeAdapterProtocol;
	traversal_adapter: TypeScriptAstTraversalAdapterProtocol;
	map_cache: SourceFileMapResolverCacheContract;
	registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
};
