import type { SystemFailureClassificationContract } from "src/analysis_protocols";
import { BoundaryFailureCategory } from "src/analysis_protocols";
import { AI_CODE_GUARD_DIRECTORY } from "src/constants";
import { CacheDirectoryTree } from "src/core/cache/cache_directory_tree";
import { LintCacheInputFile } from "src/core/cache/lint_cache_input_file";
import { LintExecutionCacheRecordSnapshot } from "src/core/cache/lint_execution/snapshots/lint_execution_cache_record_snapshot";
import {
	CACHE_DIRECTORY,
	LINT_EXECUTION_CACHE_DIRECTORY,
	LINT_EXECUTION_CACHE_FILE,
	LINT_EXECUTION_CACHE_VERSION,
} from "src/core/constants";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { BoundaryFailureClassifier } from "src/io/boundary_failure_classifier";
import { SYSTEM_FAILURE_CODES } from "src/io/constants";
import type { IOContract } from "src/io/protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeCryptoAdapterProtocol } from "src/node_adapter_protocols";
import type { LintInputFiles } from "src/project_analysis_types";
import type { CacheState, LintExecutionCacheRecord } from "src/project_analysis_types";
import type { CliOptions } from "src/task_types";

/** Responsibilities: _complete-cache lookup_, _input reuse validation_. **/
export class LintExecutionCacheLookup {
	private readonly _root: string;
	private readonly _file_io: IOContract;
	private readonly _boundary_failures: SystemFailureClassificationContract;
	private readonly _directory_tree: CacheDirectoryTree;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _crypto_adapter: NodeCryptoAdapterProtocol;

	/** Responsibilities: _cache record validation_. **/
	private parse_record(text: string): CacheState<LintExecutionCacheRecord> {
		const json_adapter = new NodeRuntimeAdapter();
		const record: LintExecutionCacheRecord = json_adapter.decode(text);
		const snapshot = new LintExecutionCacheRecordSnapshot(record);
		if (!snapshot.valid()) {
			return { available: false, value: this.empty_record() };
		}
		return { available: true, value: record };
	}

	/** Responsibilities: _order-independent selection comparison_. **/
	private same_selection(left: readonly string[], right: readonly string[]): boolean {
		if (left.length !== right.length) {
			return false;
		}
		const ordered_left = [...left];
		ordered_left.sort();
		const ordered_right = [...right];
		ordered_right.sort();
		for (let index = 0; index < ordered_left.length; index += 1) {
			if (ordered_left[index] !== ordered_right[index]) {
				return false;
			}
		}
		return true;
	}

	/** Responsibilities: _empty cache record construction_. **/
	private empty_record(): LintExecutionCacheRecord {
		return {
			cache_version: -1,
			identity: "",
			target_request: "",
			entry_files: [],
			result: { files: [], violations: [], test_target_links: [] },
			fingerprints: [],
			inputs: { files: [], project_files: [], ignored_files: [], markdown_files: [], ignore_files: [] },
			ignored_directories: [],
			directories: [],
		};
	}

	/** Responsibilities: _cache selection comparison_. **/
	private selection_matches(selection_record: LintExecutionCacheRecord, request_options: CliOptions): boolean {
		const ignored_directories_match = this.same_selection(
			selection_record.ignored_directories,
			request_options.project.ignored_directories,
		);
		if (!ignored_directories_match) {
			return false;
		}
		return this.same_selection(selection_record.entry_files, request_options.project.entry_files);
	}

	/** Responsibilities: _ignore-file content invalidation_. **/
	private ignore_files_current(record: LintExecutionCacheRecord): boolean {
		const fingerprints = new Map(record.fingerprints.map((item) => [item.file, item]));
		for (const file of record.inputs.ignore_files) {
			const previous = fingerprints.get(file);
			if (previous === undefined) {
				return false;
			}
			const input_file = new LintCacheInputFile(file, this._file_io, this._crypto_adapter);
			if (!input_file.ignore_file_matches(previous)) {
				return false;
			}
		}
		return true;
	}

	/** Responsibilities: _cache reuse eligibility_. **/
	private record_matches(candidate_record: LintExecutionCacheRecord, request_options: CliOptions): boolean {
		if (candidate_record.cache_version !== LINT_EXECUTION_CACHE_VERSION) {
			return false;
		}
		if (candidate_record.target_request !== "") {
			return false;
		}
		if (!this.selection_matches(candidate_record, request_options)) {
			return false;
		}
		if (!this.ignore_files_current(candidate_record)) {
			return false;
		}
		return this._directory_tree.fingerprints_match(candidate_record.directories);
	}

	/** Responsibilities: _cache lookup initialization_. **/
	public constructor(
		root: string,
		file_io: IOContract,
		path_adapter: NodePathAdapterProtocol,
		crypto_adapter: NodeCryptoAdapterProtocol,
	) {
		this._path_adapter = path_adapter;
		this._crypto_adapter = crypto_adapter;
		this._root = this._path_adapter.resolve(root);
		this._file_io = file_io;
		const boundary_failures = new BoundaryFailureClassifier(SYSTEM_FAILURE_CODES);
		this._boundary_failures = boundary_failures;
		this._directory_tree = new CacheDirectoryTree(this._root, file_io, this._path_adapter);
	}

	/** Responsibilities: _previous cache record lookup_. **/
	public previous_record(): CacheState<LintExecutionCacheRecord> {
		try {
			const text = this._file_io
				.file(
					this._path_adapter.join(
						this._root,
						AI_CODE_GUARD_DIRECTORY,
						CACHE_DIRECTORY,
						LINT_EXECUTION_CACHE_DIRECTORY,
						LINT_EXECUTION_CACHE_FILE,
					),
				)
				.file_text();
			return this.parse_record(text);
		} catch (error) {
			if (!this._boundary_failures.check(String(error), BoundaryFailureCategory.CacheRead)) {
				throw error;
			}
			return { available: false, value: this.empty_record() };
		}
	}

	/** Responsibilities: _reusable input selection_. **/
	public reusable_inputs(options: CliOptions): CacheState<LintInputFiles> {
		const state = this.previous_record();
		const empty = { files: [], project_files: [], ignored_files: [], markdown_files: [], ignore_files: [] };
		if (!options.review.skip_review) {
			return { available: false, value: empty };
		}
		if (!state.available) {
			return { available: false, value: empty };
		}
		const record = state.value;
		if (!this.record_matches(record, options)) {
			return { available: false, value: empty };
		}
		return { available: true, value: record.inputs };
	}
}
