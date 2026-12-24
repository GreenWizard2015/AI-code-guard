import type { SystemFailureClassificationContract } from "src/analysis_protocols";
import { BoundaryFailureCategory } from "src/analysis_protocols";
import type { GlobalAnalysisCacheContract, ProjectResolutionIdentityContract } from "src/cache_protocols";
import type { GlobalAnalysisCacheOptions } from "src/cache_types";
import { AI_CODE_GUARD_DIRECTORY, MISSING_CACHE_VALUE, PYTHON_PROJECT_CONFIGURATION_FILE } from "src/constants";
import { GlobalCacheLifecycle } from "src/core/cache/global_cache_lifecycle";
import type { GlobalCacheLifecycleOptions } from "src/core/cache/types";
import { ViolationCache } from "src/core/cache/violation_cache";
import { GLOBAL_ANALYSIS_CACHE_VERSION } from "src/core/constants";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { TypeScriptProjectResolution } from "src/focused/type_module_resolution/type_script_project_resolution";
import { BoundaryFailureClassifier } from "src/io/boundary_failure_classifier";
import { SYSTEM_FAILURE_CODES } from "src/io/constants";
import type { IOContract } from "src/io/protocols";
import type { CacheState, GlobalAnalysisCacheRecord } from "src/project_analysis_types";
import type { ReportViolationOptions, ViolationContract } from "src/reporting_protocols";

/** Responsibilities: _persistent global-analysis cache_, _selection invalidation_. **/
export class GlobalAnalysisCache implements GlobalAnalysisCacheContract {
	private readonly _cache_directory: string;
	private readonly _cache_file: string;
	private readonly _context_hash: string;
	private readonly _selection_hash: string;
	private readonly _project_resolution: ProjectResolutionIdentityContract;
	private readonly _file_io: IOContract;
	private readonly _boundary_failures: SystemFailureClassificationContract;
	private readonly _lifecycle: GlobalCacheLifecycle;

	/** Responsibilities: _cached record identity validation_. **/
	private record_is_current(record: GlobalAnalysisCacheRecord): boolean {
		if (record === null || typeof record !== "object" || Array.isArray(record)) {
			return false;
		}
		const valid_record_fields =
			Number.isFinite(record.cache_version) &&
			String(record.context_hash) === record.context_hash &&
			String(record.selection_hash) === record.selection_hash &&
			Array.isArray(record.violations);
		if (!valid_record_fields) {
			return false;
		}
		if (record.cache_version !== GLOBAL_ANALYSIS_CACHE_VERSION) {
			return false;
		}
		if (record.context_hash !== this._context_hash) {
			return false;
		}
		return record.selection_hash === this._selection_hash;
	}

	/** Responsibilities: _cached violation record validation_. **/
	private validated_violations(record: GlobalAnalysisCacheRecord): CacheState<ViolationContract[]> {
		if (!this.record_is_current(record)) {
			return { available: false, value: [] };
		}
		const cache = new ViolationCache(record.violations);
		if (!cache.valid_cache()) {
			return { available: false, value: [] };
		}
		return { available: true, value: [...cache.values()] };
	}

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

	/** Responsibilities: _cached violation decoding_. **/
	private decode_violations(record_text: string): CacheState<ViolationContract[]> {
		const json_adapter = new NodeRuntimeAdapter();
		let record: GlobalAnalysisCacheRecord;
		try {
			record = json_adapter.decode(record_text);
		} catch (error) {
			if (!this._boundary_failures.check(String(error), BoundaryFailureCategory.CacheRead)) {
				throw error;
			}
			return { available: false, value: [] };
		}
		return this.validated_violations(record);
	}

	/** Responsibilities: _global violation cache serialization_. **/
	private violation_options(violations: readonly ViolationContract[]): ReportViolationOptions[] {
		return violations.map((violation) => ({
			file: violation.file(),
			line: violation.line(),
			message: violation.message(),
			hint: violation.hint(),
			rule_id: violation.rule_id(),
			scope_category: violation.scope_category(),
		}));
	}

	/** Responsibilities: _global cache initialization_. **/
	public constructor(options: GlobalAnalysisCacheOptions) {
		const { project, dependencies } = options;
		this._file_io = dependencies.file_io;
		this._boundary_failures = new BoundaryFailureClassifier(SYSTEM_FAILURE_CODES);
		const project_root = dependencies.path_adapter.resolve(project.repo_root);
		this._cache_directory = dependencies.path_adapter.join(project_root, AI_CODE_GUARD_DIRECTORY, "cache", "global");
		const lifecycle_options: GlobalCacheLifecycleOptions = {
			cache_directory: this._cache_directory,
			file_io: this._file_io,
			failure_classification: this._boundary_failures,
			temporary_write_paths: dependencies.temporary_write_paths,
			path_adapter: dependencies.path_adapter,
			unique_token_adapter: dependencies.unique_token_adapter,
			preserve_publication_failure: false,
		};
		this._lifecycle = new GlobalCacheLifecycle(lifecycle_options);
		this._project_resolution = new TypeScriptProjectResolution(
			project_root,
			dependencies.source_io,
			dependencies.path_adapter,
			dependencies.typescript,
		);
		const resolution_identity = this._project_resolution.configuration_identity();
		const project_configuration = dependencies.path_adapter.join(project_root, PYTHON_PROJECT_CONFIGURATION_FILE);
		let project_configuration_text = MISSING_CACHE_VALUE;
		if (dependencies.source_io.source_available(project_configuration)) {
			project_configuration_text = dependencies.source_io.source_text(project_configuration);
		}
		const project_configuration_identity = project.identity.content(project_configuration_text);
		this._context_hash = project.identity.content(
			`${project.context_identity}\u0000${resolution_identity}\u0000${project_configuration_identity}`,
		);
		this._selection_hash = project.identity.selection(
			project.files,
			project.ignored_files,
			new Set(project.entry_files),
		);
		this._cache_file = dependencies.path_adapter.join(
			this._cache_directory,
			`${this._context_hash}-${this._selection_hash}-${GLOBAL_ANALYSIS_CACHE_VERSION}.json`,
		);
	}

	/** Responsibilities: _cached global violations retrieval_. **/
	public cached_violations(): CacheState<ViolationContract[]> {
		this._lifecycle.clean({ current_record: this._cache_file, remove_records: true });
		const cached_text = this.cached_record_text();
		if (!cached_text.available) {
			return { available: false, value: [] };
		}
		return this.decode_violations(cached_text.value);
	}

	/** Responsibilities: _global violations persistence_. **/
	public write(violations: readonly ViolationContract[]): void {
		const json_adapter = new NodeRuntimeAdapter();
		const record: GlobalAnalysisCacheRecord = {
			cache_version: GLOBAL_ANALYSIS_CACHE_VERSION,
			context_hash: this._context_hash,
			selection_hash: this._selection_hash,
			violations: this.violation_options(violations),
		};
		this._lifecycle.publish(this._cache_file, json_adapter.encode(record));
	}
}
