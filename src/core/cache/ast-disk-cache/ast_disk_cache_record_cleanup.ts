import type { SystemFailureClassificationContract } from "src/analysis_protocols";
import { BoundaryFailureCategory } from "src/analysis_protocols";
import { AstCacheMiss } from "src/core/cache/ast-disk-cache/ast_cache_miss";
import { AstCacheRecordState } from "src/core/cache/ast-disk-cache/records/ast_cache_record_state";
import type { AstCacheSourceIdentity, AstDiskCacheRecordCleanupOptions } from "src/core/cache/ast-disk-cache/types";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import type { IOContract } from "src/io/protocols";
import type { AstCacheRecord } from "src/model_types";
import type { NodeCryptoAdapterProtocol } from "src/node_adapter_protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { AstCacheEntryContract } from "src/source_protocols";

/** Responsibilities: _cache record validation_, _cache entry retention_. **/
export class AstDiskCacheRecordCleanup {
	private readonly _cache_directory: string;
	private readonly _project_identity: string;
	private readonly _file_io: IOContract;
	private readonly _failure_classification: SystemFailureClassificationContract;
	private readonly _cleaned_entries: Map<string, AstCacheEntryContract>;
	private readonly _unavailable_reason: string = "cache file unavailable";
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _crypto_adapter: NodeCryptoAdapterProtocol;

	/** Responsibilities: _cache record validation_. **/
	private validated_record(file: string): AstCacheEntryContract {
		const json_adapter = new NodeRuntimeAdapter();
		try {
			const record: AstCacheRecord = json_adapter.decode(this._file_io.file(file).file_text());
			const state = new AstCacheRecordState({
				cache_directory: this._cache_directory,
				cache_file: file,
				project_identity: this._project_identity,
				record,
				path_adapter: this._path_adapter,
				crypto_adapter: this._crypto_adapter,
			});
			return state.validated_entry(this._file_io);
		} catch (error) {
			if (!this._failure_classification.check(String(error), BoundaryFailureCategory.CacheRead)) {
				throw error;
			}
			return new AstCacheMiss(file, this._unavailable_reason);
		}
	}

	/** Responsibilities: _record cleanup state_. **/
	public constructor(options: AstDiskCacheRecordCleanupOptions) {
		this._cache_directory = options.cache_directory;
		this._project_identity = options.project_identity;
		this._file_io = options.file_io;
		this._failure_classification = options.failure_classification;
		this._cleaned_entries = options.cleaned_entries;
		this._path_adapter = options.path_adapter;
		this._crypto_adapter = options.crypto_adapter;
	}

	/** Responsibilities: _cache record pruning_. **/
	public remove_unused_record(file: string): void {
		const entry = this.validated_record(file);
		if (!entry.present()) {
			try {
				this._file_io.file(file).remove_file();
			} catch (error) {
				if (!this._failure_classification.check(String(error), BoundaryFailureCategory.System)) {
					throw error;
				}
			}
			return;
		}
		this._cleaned_entries.set(this._path_adapter.resolve(file), entry);
	}

	/** Responsibilities: _cache record lookup_. **/
	public cache_entry(path: string, source_file: string, source_hash: string): AstCacheEntryContract {
		const json_adapter = new NodeRuntimeAdapter();
		try {
			const record: AstCacheRecord = json_adapter.decode(this._file_io.file(path).file_text());
			const state = new AstCacheRecordState({
				cache_directory: this._cache_directory,
				cache_file: path,
				project_identity: this._project_identity,
				record,
				path_adapter: this._path_adapter,
				crypto_adapter: this._crypto_adapter,
			});
			const identity: AstCacheSourceIdentity = { source_file, source_hash };
			return state.entry(identity);
		} catch (error) {
			if (!this._failure_classification.check(String(error), BoundaryFailureCategory.CacheRead)) {
				throw error;
			}
			return new AstCacheMiss(source_file, this._unavailable_reason);
		}
	}
}
