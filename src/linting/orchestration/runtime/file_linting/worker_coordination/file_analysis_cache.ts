import type { SystemFailureClassificationContract } from "src/analysis_protocols";
import { BoundaryFailureCategory } from "src/analysis_protocols";
import { IGNORED_DIRS, SOURCE_EXTENSIONS } from "src/constants";
import type {
	FileAnalysisCacheCandidate,
	FileAnalysisCacheContract,
	FileAnalysisCacheEntryContract,
	FileAnalysisCacheInput,
} from "src/cache_protocols";
import type { FileAnalysisCacheOptions } from "src/cache_types";
import { AI_CODE_GUARD_DIRECTORY } from "src/constants";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { TypeScriptProjectResolution } from "src/focused/type_module_resolution/type_script_project_resolution";
import { BoundaryFailureClassifier } from "src/io/boundary_failure_classifier";
import { SYSTEM_FAILURE_CODES } from "src/io/constants";
import type { IOContract } from "src/io/protocols";
import { FileAnalysisCacheEntry } from "src/linting/orchestration/runtime/file_linting/worker_coordination/file_analysis_cache_entry";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { CacheState, FileAnalysisCacheRecord } from "src/project_analysis_types";
import type { ViolationContract } from "src/reporting_protocols";
import type { ProjectAnalysisIdentityContract } from "src/runtime_protocols";
import type { LintSourceRecordData } from "src/source_types";

/** Responsibilities: _persistent file-analysis cache_, _project-context invalidation_. **/
export class FileAnalysisCache implements FileAnalysisCacheContract {
	private readonly _cache_directory: string;
	private readonly _context_base: string;
	private readonly _analysis_identity: ProjectAnalysisIdentityContract;
	private readonly _resolution_identity: string;
	private readonly _file_io: IOContract;
	private readonly _boundary_failures: SystemFailureClassificationContract;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _directory_context_hashes: Map<string, string>;

	/** Responsibilities: _atomic cache persistence_. **/
	private persist(target_file: string, payload: FileAnalysisCacheRecord): void {
		const node_process_adapter = new NodeRuntimeAdapter();
		const json_adapter = new NodeRuntimeAdapter();
		const temporary = `${target_file}.${node_process_adapter.id()}.tmp`;
		this._file_io.file(temporary).write_text(json_adapter.encode(payload));
		this._file_io.file(temporary).move_to(this._file_io.file(target_file));
	}

	/** Responsibilities: _cache candidate metadata validation_. **/
	private candidate_valid(record: FileAnalysisCacheRecord): boolean {
		if (record === null || typeof record !== "object" || Array.isArray(record)) {
			return false;
		}
		if (String(record.source_file) !== record.source_file) {
			return false;
		}
		return record.ignored === true || record.ignored === false;
	}

	/** Responsibilities: _file cache entry construction_. **/
	private cache_entry(file: string, text: string, ignored: boolean): FileAnalysisCacheEntryContract {
		const parent_directory = this._path_adapter.dirname(this._path_adapter.resolve(file));
		let context_hash = this._directory_context_hashes.get(parent_directory);
		if (context_hash === undefined) {
			const parent_identity = this.source_directory_identity(parent_directory);
			const directory_context = this._analysis_identity.content(parent_identity);
			context_hash = this._analysis_identity.content(`${this._context_base}\u0000${directory_context}`);
			this._directory_context_hashes.set(parent_directory, context_hash);
		}
		return new FileAnalysisCacheEntry(
			{
				cache_directory: this._cache_directory,
				context_hash,
				file,
				source_hash: this._analysis_identity.content(text),
				ignored,
				analysis_identity: this._analysis_identity,
			},
			this._path_adapter,
		);
	}

	/** Responsibilities: _source-relevant directory identity_. **/
	private source_directory_identity(directory: string): string {
		const separator = "\u0000";
		const entries: string[] = [];
		for (const entry of this._file_io.list_entries(directory)) {
			if (entry.is_directory) {
				if (!IGNORED_DIRS.has(entry.name)) {
					entries.push(`${entry.name}${separator}directory`);
				}
				continue;
			}
			const extension = entry.name.slice(entry.name.lastIndexOf("."));
			if (entry.is_file && SOURCE_EXTENSIONS.has(extension)) {
				entries.push(`${entry.name}${separator}file`);
			}
		}
		entries.sort();
		return `${this._path_adapter.resolve(directory)}${separator}${entries.join(separator)}${separator}`;
	}

	/** Responsibilities: _cache candidate validation_. **/
	private stale_candidate(candidate: FileAnalysisCacheCandidate): boolean {
		const { cache_file, record, current } = candidate;
		if (!this.candidate_valid(record)) {
			return true;
		}
		const source_file = this._path_adapter.resolve(record.source_file);
		const text = current.get(source_file);
		if (text === undefined) {
			return true;
		}
		const entry = this.cache_entry(source_file, text, record.ignored);
		return !entry.cached_violations(record, cache_file).available;
	}

	/** Responsibilities: _stale cache record detection_. **/
	private stale_record(cache_file: string, current: ReadonlyMap<string, string>): boolean {
		const json_adapter = new NodeRuntimeAdapter();
		try {
			const record: FileAnalysisCacheRecord = json_adapter.decode(this._file_io.file(cache_file).file_text());
			return this.stale_candidate({ cache_file, record, current });
		} catch (error) {
			if (!this._boundary_failures.check(String(error), BoundaryFailureCategory.CacheRead)) {
				throw error;
			}
			return true;
		}
	}

	/** Responsibilities: _cache initialization_, _project identity_. **/
	public constructor(options: FileAnalysisCacheOptions, path_adapter: NodePathAdapterProtocol) {
		this._analysis_identity = options.analysis_identity;
		this._directory_context_hashes = new Map<string, string>();
		this._file_io = options.file_io;
		this._path_adapter = path_adapter;
		this._boundary_failures = new BoundaryFailureClassifier(SYSTEM_FAILURE_CODES);
		const project_resolution = new TypeScriptProjectResolution(
			this._path_adapter.resolve(options.repo_root),
			options.source_io,
			this._path_adapter,
			options.typescript,
		);
		this._resolution_identity = project_resolution.configuration_identity();
		this._cache_directory = this._path_adapter.join(
			this._path_adapter.resolve(options.repo_root),
			AI_CODE_GUARD_DIRECTORY,
			"cache",
			"file",
		);
		this._context_base = this._analysis_identity.content(
			`${options.context_identity}\u0000${this._resolution_identity}\u0000${this._path_adapter.resolve(options.repo_root)}`,
		);
	}

	/** Responsibilities: _cached file violations retrieval_. **/
	public cached_violations(input: FileAnalysisCacheInput): CacheState<ViolationContract[]> {
		const json_adapter = new NodeRuntimeAdapter();
		try {
			const { file, text, ignored } = input;
			const entry = this.cache_entry(file, text, ignored);
			const record: FileAnalysisCacheRecord = json_adapter.decode(this._file_io.file(entry.path()).file_text());
			return entry.cached_violations(record, entry.path());
		} catch (error) {
			if (!this._boundary_failures.check(String(error), BoundaryFailureCategory.CacheRead)) {
				throw error;
			}
			return { available: false, value: [] };
		}
	}

	/** Responsibilities: _file violations persistence_. **/
	public write(input: FileAnalysisCacheInput, violations: readonly ViolationContract[]): void {
		try {
			const { file, text, ignored } = input;
			const entry = this.cache_entry(file, text, ignored);
			const record = entry.record(violations);
			this._file_io.create_directory(this._cache_directory);
			this.persist(entry.path(), record);
		} catch (error) {
			if (!this._boundary_failures.check(String(error), BoundaryFailureCategory.System)) {
				throw error;
			}
		}
	}

	/** Responsibilities: _stale file-analysis cache removal_. **/
	public clean_unused_records(records: readonly LintSourceRecordData[]): void {
		const current = new Map(records.map((record) => [this._path_adapter.resolve(record.absolute_path), record.text]));
		try {
			for (const entry of this._file_io.list_entries(this._cache_directory)) {
				if (!entry.is_file || !entry.name.endsWith(".json")) {
					continue;
				}
				const cache_file = this._path_adapter.join(this._cache_directory, entry.name);
				if (this.stale_record(cache_file, current)) {
					this._file_io.file(cache_file).remove_file();
				}
			}
		} catch (error) {
			if (!this._boundary_failures.check(String(error), BoundaryFailureCategory.System)) {
				throw error;
			}
		}
	}
}
