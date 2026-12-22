import type { NormalizedAstFile } from "src/types";
import type { AstCacheRecord } from "src/model_types";
import type { IOContract } from "src/io/protocols";
import type { AstCacheEntryContract } from "src/source_protocols";
import type { SystemFailureClassificationContract } from "src/analysis_protocols";
import type { NodeCryptoAdapterProtocol } from "src/node_adapter_protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ProjectAnalysisIdentityContract } from "src/runtime_protocols";
import type { NodeUniqueTokenAdapterProtocol } from "src/node_adapter_protocols";

/** Responsibilities: _AST disk cache options_. **/
export type AstDiskCacheOptions = {
	readonly repo_root: string;
	readonly project_identity: string;
	readonly analysis_identity: ProjectAnalysisIdentityContract;
	readonly cache_owner: string;
	readonly file_io: IOContract;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly crypto_adapter: NodeCryptoAdapterProtocol;
	readonly unique_token_adapter: NodeUniqueTokenAdapterProtocol;
};

/** Responsibilities: _AST cache cleanup callback_. **/
export type CallableAstCacheRecordCleaner = (path: string) => void;

export type AstCacheSourceIdentity = {
	readonly source_file: string;
	readonly source_hash: string;
};

export type AstCacheWriteRequest = {
	readonly source_file: string;
	readonly source_text: string;
	readonly ast: NormalizedAstFile;
};

export type AstCachePublication = {
	readonly path: string;
	readonly record: AstCacheRecord;
};

/** Responsibilities: _AST cache record cleanup dependencies_. **/
export type AstDiskCacheRecordCleanupOptions = {
	readonly cache_directory: string;
	readonly project_identity: string;
	readonly file_io: IOContract;
	readonly failure_classification: SystemFailureClassificationContract;
	readonly cleaned_entries: Map<string, AstCacheEntryContract>;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly crypto_adapter: NodeCryptoAdapterProtocol;
};

/** Responsibilities: _AST cache record state dependencies_. **/
export type AstCacheRecordStateOptions = {
	readonly cache_directory: string;
	readonly cache_file: string;
	readonly project_identity: string;
	readonly record: AstCacheRecord;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly crypto_adapter: NodeCryptoAdapterProtocol;
};
