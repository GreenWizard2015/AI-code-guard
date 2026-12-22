import type { SystemFailureClassificationContract } from "src/analysis_protocols";
import { BoundaryFailureCategory } from "src/analysis_protocols";
import { AI_CODE_GUARD_DIRECTORY, TYPESCRIPT_CACHE_OWNER } from "src/constants";
import { AstDiskCacheRecordCleanup } from "src/core/cache/ast-disk-cache/ast_disk_cache_record_cleanup";
import { AstDiskCacheTemporaryFiles } from "src/core/cache/ast-disk-cache/ast_disk_cache_temporary_files";
import { AstCacheAstSerializer } from "src/core/cache/ast-disk-cache/records/ast_cache_ast_serializer";
import type {
	AstCachePublication,
	AstCacheWriteRequest,
	CallableAstCacheRecordCleaner,
} from "src/core/cache/ast-disk-cache/types";
import type { AstDiskCacheOptions } from "src/core/cache/ast-disk-cache/types";
import { AST_ANALYSIS_CACHE_VERSION, CACHE_DIRECTORY } from "src/core/constants";
import { BoundaryFailureClassifier } from "src/io/boundary_failure_classifier";
import { SYSTEM_FAILURE_CODES } from "src/io/constants";
import type { IOContract } from "src/io/protocols";
import type { AstCacheRecord } from "src/model_types";
import type { NodeCryptoAdapterProtocol } from "src/node_adapter_protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { AstCacheEntryContract, AstDiskCacheContract } from "src/source_protocols";
import type { NormalizedAstFile } from "src/types";

/** Responsibilities: _AST cache storage_, _source freshness_. **/
export class AstDiskCache implements AstDiskCacheContract {
	private readonly _cache_directory: string;
	private readonly _project_identity: string;
	private readonly _file_io: IOContract;
	private readonly _boundary_failures: SystemFailureClassificationContract;
	private readonly _temporary_files: AstDiskCacheTemporaryFiles;
	private readonly _record_cleanup: AstDiskCacheRecordCleanup;
	private readonly _cleaned_entries: Map<string, AstCacheEntryContract>;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _crypto_adapter: NodeCryptoAdapterProtocol;

	/** Responsibilities: _cache filename hash construction_. **/
	private cache_path(absolute_file: string, source_hash: string): string {
		const key = this._crypto_adapter.digest_text([
			`${AST_ANALYSIS_CACHE_VERSION}\u0000${this._project_identity}\u0000${absolute_file}\u0000${source_hash}`,
		]);
		return this._path_adapter.join(this._cache_directory, `${key}.json`);
	}

	/** Responsibilities: _cache record preparation_. **/
	private prepare_record(request: AstCacheWriteRequest): AstCachePublication {
		const absolute_file = this._path_adapter.resolve(request.source_file);
		const source_hash = this._crypto_adapter.digest_text([request.source_text]);
		const path = this.cache_path(absolute_file, source_hash);
		this._cleaned_entries.delete(this._path_adapter.resolve(path));
		const serializer = new AstCacheAstSerializer(request.ast);
		const record: AstCacheRecord = {
			cache_version: AST_ANALYSIS_CACHE_VERSION,
			project_identity: this._project_identity,
			source_file: absolute_file,
			source_hash,
			ast: serializer.value(),
		};
		return { path, record };
	}

	/** Responsibilities: _cache directory record cleanup_. **/
	private clean_records(remove_record: CallableAstCacheRecordCleaner): void {
		this._cleaned_entries.clear();
		try {
			if (!this._file_io.file(this._cache_directory).path_exists()) {
				return;
			}
			this.clean_directory_entries(remove_record);
		} catch (error) {
			if (!this._boundary_failures.check(String(error), BoundaryFailureCategory.System)) {
				throw error;
			}
			this._cleaned_entries.clear();
		}
	}

	/** Responsibilities: _cache directory entry cleanup_. **/
	private clean_directory_entries(remove_record: CallableAstCacheRecordCleaner): void {
		for (const entry of this._file_io.list_files(this._cache_directory)) {
			const path = this._path_adapter.join(this._cache_directory, entry);
			if (entry.endsWith(".tmp")) {
				this._temporary_files.remove_abandoned(this._file_io.file(path), entry);
				continue;
			}
			if (entry.endsWith(".json")) {
				remove_record(path);
			}
		}
	}

	/** Responsibilities: _unexpected snapshot record cleanup_. **/
	private remove_stale_record(path: string, expected_records: ReadonlySet<string>): void {
		if (expected_records.has(this._path_adapter.resolve(path))) {
			return;
		}
		try {
			this._file_io.file(path).remove_file();
		} catch (error) {
			if (!this._boundary_failures.check(String(error), BoundaryFailureCategory.System)) {
				throw error;
			}
		}
	}

	/** Responsibilities: _AST cache initialization_. **/
	public constructor(options: AstDiskCacheOptions) {
		const {
			repo_root,
			project_identity,
			analysis_identity,
			cache_owner,
			file_io,
			path_adapter,
			crypto_adapter,
			unique_token_adapter,
		} = options;
		let resolved_cache_owner = TYPESCRIPT_CACHE_OWNER;
		if (cache_owner.length > 0) {
			resolved_cache_owner = cache_owner;
		}
		this._path_adapter = path_adapter;
		this._crypto_adapter = crypto_adapter;
		this._cache_directory = this._path_adapter.join(
			this._path_adapter.resolve(repo_root),
			AI_CODE_GUARD_DIRECTORY,
			CACHE_DIRECTORY,
			"ast",
			resolved_cache_owner,
		);
		this._file_io = file_io;
		this._boundary_failures = new BoundaryFailureClassifier(SYSTEM_FAILURE_CODES);
		this._project_identity = analysis_identity.ast_cache_identity(project_identity);
		this._cleaned_entries = new Map<string, AstCacheEntryContract>();
		const temporary_write_paths = new Set<string>();
		this._temporary_files = new AstDiskCacheTemporaryFiles(
			this._file_io,
			this._boundary_failures,
			temporary_write_paths,
			unique_token_adapter,
		);
		this._record_cleanup = new AstDiskCacheRecordCleanup({
			cache_directory: this._cache_directory,
			project_identity: this._project_identity,
			file_io: this._file_io,
			failure_classification: this._boundary_failures,
			cleaned_entries: this._cleaned_entries,
			path_adapter: this._path_adapter,
			crypto_adapter: this._crypto_adapter,
		});
	}

	/** Responsibilities: _unused AST cache cleanup_. **/
	public clean_unused_records(): void {
		this.clean_records((path) => this._record_cleanup.remove_unused_record(path));
	}

	/** Responsibilities: _snapshot cache cleanup_. **/
	public clean_to_snapshot(source_texts: ReadonlyMap<string, string>): void {
		const source_entries = [...source_texts];
		const expected_paths = source_entries.map(([source_file, source_text]) =>
			this._path_adapter.resolve(this.cache_path(source_file, this._crypto_adapter.digest_text([source_text]))),
		);
		const expected_records = new Set(expected_paths);
		this.clean_records((path) => this.remove_stale_record(path, expected_records));
	}

	/** Responsibilities: _persistent AST content resolution_. **/
	public content(source_file: string, source_text: string): AstCacheEntryContract {
		const absolute_file = this._path_adapter.resolve(source_file);
		const source_hash = this._crypto_adapter.digest_text([source_text]);
		const path = this.cache_path(absolute_file, source_hash);
		const key = this._path_adapter.resolve(path);
		const cleaned_entry = this._cleaned_entries.get(key);
		if (cleaned_entry !== undefined) {
			this._cleaned_entries.delete(key);
			return cleaned_entry;
		}
		return this._record_cleanup.cache_entry(path, source_file, source_hash);
	}

	/** Responsibilities: _persistent AST storage_. **/
	public write(source_file: string, source_text: string, ast: NormalizedAstFile): void {
		try {
			const publication = this.prepare_record({ source_file, source_text, ast });
			this._file_io.create_directory(this._cache_directory);
			this._temporary_files.persist(publication.path, publication.record);
		} catch (error) {
			if (!this._boundary_failures.check(String(error), BoundaryFailureCategory.System)) {
				throw error;
			}
		}
	}
}
