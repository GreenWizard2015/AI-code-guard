import { join } from "node:path";
import { AI_CODE_GUARD_DIRECTORY } from "src/constants";
import { GlobalAnalysisCache } from "src/core/cache/global_analysis_cache";
import { ViolationValue } from "src/model/violation_value";
import type { CachePublicationConcurrentWriterFileIO } from "tests/bridge/ts/core/cache/cache_publication_concurrent_writer_file_io";
import type { FileAnalysisCacheWorkspace } from "tests/bridge/ts/runner/orchestration/runtime/file-analysis-cache-workspace";
import type { GlobalAnalysisCacheReentrantWriterScenarioDependencies } from "tests/core/cache/types";

/** Responsibilities: _reentrant cache writing_, _published cache results_. **/
export class GlobalAnalysisCacheReentrantWriterScenario {
	private readonly _file_io: CachePublicationConcurrentWriterFileIO;
	private readonly _fixture: FileAnalysisCacheWorkspace;
	private readonly _first_cache: GlobalAnalysisCache;
	private readonly _second_cache: GlobalAnalysisCache;

	/** Responsibilities: _nested violation construction_. **/
	private nested_violation(): ViolationValue {
		return new ViolationValue({
			file: this._fixture._violation.file(),
			line: this._fixture._violation.line(),
			message: "nested writer result",
			hint: this._fixture._violation.hint(),
			rule_id: this._fixture._violation.rule_id(),
			scope_category: this._fixture._violation.scope_category(),
		});
	}

	/** Responsibilities: _reentrant cache dependencies_. **/
	public constructor(dependencies: GlobalAnalysisCacheReentrantWriterScenarioDependencies) {
		this._file_io = dependencies.file_io;
		this._fixture = dependencies.fixture;
		const options = this._fixture.global_cache_options(new Set([this._fixture._file]), new Set(), []);
		this._first_cache = new GlobalAnalysisCache(options);
		this._second_cache = new GlobalAnalysisCache(options);
	}

	/** Responsibilities: _nested writer state_. **/
	public nested_writer_temporary_state(): { nested_write_count: number; remaining_temporary_files: string[] } {
		const cache_directory = join(this._fixture._root, AI_CODE_GUARD_DIRECTORY, "cache", "global");
		this._file_io.schedule_write(() => this._second_cache.write([this.nested_violation()]));
		this._first_cache.write([this._fixture._violation]);
		return {
			nested_write_count: this._file_io.completed_write_count(),
			remaining_temporary_files: this._file_io.temporary_files(cache_directory),
		};
	}

	/** Responsibilities: _outer result publication observation_. **/
	public published_result_state(): {
		first_available: boolean;
		first_messages: string[];
		second_available: boolean;
		second_messages: string[];
		expected_message: string;
	} {
		this._file_io.schedule_write(() => this._second_cache.write([this.nested_violation()]));
		this._first_cache.write([this._fixture._violation]);
		const first_result = this._first_cache.cached_violations();
		const second_result = this._second_cache.cached_violations();
		return {
			first_available: first_result.available,
			first_messages: first_result.value.map((violation) => violation.message()),
			second_available: second_result.available,
			second_messages: second_result.value.map((violation) => violation.message()),
			expected_message: this._fixture._violation.message(),
		};
	}
}
