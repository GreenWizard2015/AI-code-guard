import type { FileCacheLookupTotals } from "src/cache_protocols";
import { MathAdapter } from "src/core/math_adapter";
import type { FileLintExecution, FileLinterWorkerContract } from "src/linting/file_linting/types";
import type { ViolationContract } from "src/reporting_protocols";

/** Responsibilities: _file cache policy_, _requested file batch execution_. **/
export class FileLintBatch {
	private readonly _worker: FileLinterWorkerContract;
	private readonly _cache_enabled: boolean;
	private readonly _execution: FileLintExecution;

	/** Responsibilities: _cache lookup totals_. **/
	private cache_lookup_totals(): FileCacheLookupTotals {
		const { source } = this._execution.options;
		const file_cache = this._execution.cache;
		let hits = 0;
		let misses = 0;
		for (const file of source.files) {
			const source_record = source.context.source_record(file);
			const cached = file_cache.cached_violations({
				file,
				text: source_record.text,
				ignored: source.ignored_files.has(file),
			});
			if (cached.available) {
				hits += 1;
			} else {
				misses += 1;
			}
		}
		return { hits, misses };
	}

	/** Responsibilities: _cache miss percentage_. **/
	private cache_miss_percentage(): number {
		const math_adapter = new MathAdapter();
		const { hits, misses } = this.cache_lookup_totals();
		const lookups = hits + misses;
		if (lookups === 0) {
			return 0;
		}
		return math_adapter.ceil((misses * 100) / lookups);
	}

	/** Responsibilities: _cache miss policy validation_. **/
	private validate_cache_miss(): void {
		const miss_percentage = this.cache_miss_percentage();
		const { source } = this._execution.options;
		if (miss_percentage > source.cache_miss_usage) {
			throw new Error(
				`Cache miss usage ${miss_percentage}% exceeds the configured maximum of ${source.cache_miss_usage}%; cache was not written.`,
			);
		}
	}

	/** Responsibilities: _batch worker initialization_. **/
	public constructor(worker: FileLinterWorkerContract, cache_enabled: boolean, execution: FileLintExecution) {
		this._worker = worker;
		this._cache_enabled = cache_enabled;
		this._execution = execution;
	}

	/** Responsibilities: _file batch cache preparation_. **/
	public prepare_cache(): void {
		const { options, cache } = this._execution;
		const { source, services } = options;
		if (this._cache_enabled && source.cache_miss_usage < 101) {
			this.validate_cache_miss();
		}
		if (this._cache_enabled && services.clean_cache_records) {
			cache.clean_unused_records(source.context.files());
		}
	}

	/** Responsibilities: _requested file batch execution_. **/
	public lint_files(): ViolationContract[] {
		const { options } = this._execution;
		const { source } = options;
		const violations: ViolationContract[] = [];
		for (const file of source.files) {
			violations.push(...this._worker.lint_file(file, this._execution));
		}
		return violations;
	}
}
