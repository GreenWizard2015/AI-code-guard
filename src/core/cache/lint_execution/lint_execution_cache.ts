import type { SystemFailureClassificationContract } from "src/analysis_protocols";
import { BoundaryFailureCategory } from "src/analysis_protocols";
import type { LintExecutionCacheContract, LintExecutionCacheRecordSnapshotContract } from "src/cache_protocols";
import { GlobalCacheLifecycle } from "src/core/cache/global_cache_lifecycle";
import { LintExecutionCacheRecordSnapshot } from "src/core/cache/lint_execution/snapshots/lint_execution_cache_record_snapshot";
import type { GlobalCacheLifecycleOptions } from "src/core/cache/types";
import { LINT_EXECUTION_CACHE_VERSION } from "src/core/constants";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { BoundaryFailureClassifier } from "src/io/boundary_failure_classifier";
import { SYSTEM_FAILURE_CODES } from "src/io/constants";
import type { IOContract } from "src/io/protocols";
import { ViolationValue } from "src/model/violation_value";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeUniqueTokenAdapterProtocol } from "src/node_adapter_protocols";
import type { CachedLintExecutionResult, LintInputFiles, LintRunResult } from "src/project_analysis_types";
import type {
	CacheState,
	LintDirectoryFingerprint,
	LintExecutionCacheRecord,
	LintExecutionCacheState,
	LintFileFingerprint,
} from "src/project_analysis_types";
import type { TestTargetLink } from "src/task_types";

/** Responsibilities: _complete lint result reuse_, _content invalidation_. **/
export class LintExecutionCache implements LintExecutionCacheContract {
	private readonly _cache_file: string;
	private readonly _identity: string;
	private readonly _target_request: string;
	private readonly _entry_files: string[];
	private readonly _fingerprints: LintFileFingerprint[];
	private readonly _inputs: LintInputFiles;
	private readonly _ignored_directories: string[];
	private readonly _directories_snapshot: LintDirectoryFingerprint[];
	private readonly _file_io: IOContract;
	private readonly _boundary_failures: SystemFailureClassificationContract;
	private readonly _cache_lifecycle: GlobalCacheLifecycle;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _cached record text access_. **/
	private cached_record_text(): CacheState<string> {
		try {
			return { available: true, value: this._file_io.file(this._cache_file).file_text() };
		} catch (error) {
			if (!this._boundary_failures.check(String(error), BoundaryFailureCategory.CacheRead)) {
				throw error;
			}
			return { available: false, value: "" };
		}
	}

	/** Responsibilities: _cached result decoding_. **/
	private decode_result(record_text: string): CacheState<CachedLintExecutionResult> {
		const json_adapter = new NodeRuntimeAdapter();
		let record: LintExecutionCacheRecord;
		try {
			record = json_adapter.decode(record_text);
		} catch (error) {
			if (!this._boundary_failures.check(String(error), BoundaryFailureCategory.CacheRead)) {
				throw error;
			}
			return { available: false, value: { report: { files: [], violations: [] }, test_target_links: [] } };
		}
		const snapshot = new LintExecutionCacheRecordSnapshot(record);
		if (!this.cache_record_valid(record, snapshot)) {
			return { available: false, value: { report: { files: [], violations: [] }, test_target_links: [] } };
		}
		return { available: true, value: this.cache_result(record) };
	}

	/** Responsibilities: _cached result validity_. **/
	private cache_record_valid(
		candidate_record: LintExecutionCacheRecord,
		snapshot: LintExecutionCacheRecordSnapshotContract,
	): boolean {
		if (!snapshot.valid()) {
			return false;
		}
		if (candidate_record.cache_version !== LINT_EXECUTION_CACHE_VERSION) {
			return false;
		}
		return snapshot.identity_matches(this._identity);
	}

	/** Responsibilities: _cached result conversion_. **/
	private cache_result(validated_record: LintExecutionCacheRecord): CachedLintExecutionResult {
		return {
			report: {
				files: validated_record.result.files,
				violations: validated_record.result.violations.map((violation) => new ViolationValue(violation)),
			},
			test_target_links: validated_record.result.test_target_links,
		};
	}

	/** Responsibilities: _cache state assignment_. **/
	public constructor(
		state: LintExecutionCacheState,
		file_io: IOContract,
		temporary_write_paths: Set<string>,
		path_adapter: NodePathAdapterProtocol,
		unique_token_adapter: NodeUniqueTokenAdapterProtocol,
	) {
		this._cache_file = state.cache_file;
		this._identity = state.identity;
		this._target_request = state.target_request;
		this._entry_files = state.entry_files;
		this._fingerprints = state.fingerprints;
		this._inputs = state.inputs;
		this._ignored_directories = state.ignored_directories;
		this._directories_snapshot = state.directories;
		this._file_io = file_io;
		this._path_adapter = path_adapter;
		this._boundary_failures = new BoundaryFailureClassifier(SYSTEM_FAILURE_CODES);
		const lifecycle_options: GlobalCacheLifecycleOptions = {
			cache_directory: this._path_adapter.dirname(this._cache_file),
			file_io: this._file_io,
			failure_classification: this._boundary_failures,
			temporary_write_paths,
			path_adapter: this._path_adapter,
			unique_token_adapter,
			preserve_publication_failure: true,
		};
		this._cache_lifecycle = new GlobalCacheLifecycle(lifecycle_options);
	}

	/** Responsibilities: _cached complete result retrieval_. **/
	public cached_result(): CacheState<LintRunResult> {
		const cached = this.cached_execution();
		return { available: cached.available, value: cached.value.report };
	}

	/** Responsibilities: _cached execution retrieval_. **/
	public cached_execution(): CacheState<CachedLintExecutionResult> {
		this._cache_lifecycle.clean({ current_record: this._cache_file, remove_records: false });
		const cached_text = this.cached_record_text();
		if (!cached_text.available) {
			return { available: false, value: { report: { files: [], violations: [] }, test_target_links: [] } };
		}
		return this.decode_result(cached_text.value);
	}

	/** Responsibilities: _cached complete result persistence_. **/
	public write(result: LintRunResult): void {
		this.write_execution(result, []);
	}

	/** Responsibilities: _cached execution publication_. **/
	public write_execution(result: LintRunResult, test_target_links: readonly TestTargetLink[]): void {
		const json_adapter = new NodeRuntimeAdapter();
		const record: LintExecutionCacheRecord = {
			cache_version: LINT_EXECUTION_CACHE_VERSION,
			identity: this._identity,
			target_request: this._target_request,
			entry_files: this._entry_files,
			result: {
				files: result.files,
				violations: result.violations.map((violation) => ({
					file: violation.file(),
					line: violation.line(),
					message: violation.message(),
					hint: violation.hint(),
					rule_id: violation.rule_id(),
					scope_category: violation.scope_category(),
				})),
				test_target_links: [...test_target_links],
			},
			fingerprints: this._fingerprints,
			inputs: this._inputs,
			ignored_directories: this._ignored_directories,
			directories: this._directories_snapshot,
		};
		this._cache_lifecycle.publish(this._cache_file, json_adapter.encode(record));
	}
}
