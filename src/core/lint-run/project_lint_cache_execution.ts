import type { LintExecutionCachePreparerContract } from "src/cache_protocols";
import { LintExecutionCachePreparer } from "src/core/cache/lint_execution/lint_execution_cache_preparer";
import type { CompleteCachePreparation } from "src/core/cache/types";
import { FILE_ANALYSIS_CACHE_NAME } from "src/core/constants";
import { ProjectLintSnapshotExecution } from "src/core/lint-run/project_lint_snapshot_execution";
import type {
	ProjectLintExecutionContract,
	ProjectLintExecutionOptions,
	ProjectLintExecutionResult,
} from "src/core/lint-run/types";
import { MathAdapter } from "src/core/math_adapter";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { FilterCheckState } from "src/core/support/reporting/filter_check_state";
import { LintReportMode } from "src/lint_execution_types";
import { ProjectTestTargetImportPaths } from "src/linting/test-target-imports/project_test_target_import_paths";
import type { CacheStatistic, LintExecutionReport } from "src/runtime_types";
import type { TestTargetLink } from "src/task_types";

/** Responsibilities: _complete cache execution_, _cache miss handling_. **/
export class ProjectLintCacheExecution implements ProjectLintExecutionContract {
	private readonly _options: ProjectLintExecutionOptions;
	private readonly _project_root: string;

	/** Responsibilities: _cache preparer creation_. **/
	private cache_preparer(): LintExecutionCachePreparerContract {
		const { options, stage_timer, lint_run_factory, file_io, source_io, analysis_identity } = this._options;
		return new LintExecutionCachePreparer({
			options,
			stage_timer,
			lint_input_discovery: lint_run_factory,
			file_io,
			source_io,
			analysis_identity,
			path_adapter: this._options.project_context_adapters.node_path_adapter,
			crypto_adapter: this._options.project_context_adapters.node_crypto_adapter,
			unique_token_adapter: this._options.project_context_adapters.unique_token_adapter,
			typescript: this._options.typescript_ast_adapters.typescript,
		});
	}

	/** Responsibilities: _cached test link collection_. **/
	private cached_test_links(report: LintExecutionReport): TestTargetLink[] {
		const path_adapter = this._options.project_context_adapters.node_path_adapter;
		const import_paths = new ProjectTestTargetImportPaths({
			root: this._project_root,
			context: report.context,
			map_cache: new SourceFileMapCache(),
			import_index: new PythonImportFileIndex(path_adapter),
			path_adapter,
			ast_adapters: this._options.typescript_ast_adapters,
		});
		return this._options.stage_timer.measure("startup.complete-cache-test-target-links", () =>
			import_paths.test_target_links(),
		);
	}

	/** Responsibilities: _incomplete cache preparation_. **/
	private prepared_cache_miss(
		preparer: LintExecutionCachePreparerContract,
		initial: CompleteCachePreparation,
	): CompleteCachePreparation {
		if (initial.snapshot_complete) {
			return initial;
		}
		return this._options.stage_timer.measure("startup.cache-miss-preparation", () =>
			preparer.prepare_for_inputs(initial.inputs),
		);
	}

	/** Responsibilities: _cache miss publication_. **/
	private publish_cache_miss(prepared: CompleteCachePreparation): ProjectLintExecutionResult {
		const request = {
			inputs: prepared.inputs,
			source_texts: prepared.source_texts,
			configuration_snapshot_complete: prepared.snapshot_complete,
			apply_source_filters: true,
			mode: LintReportMode.PROJECT,
		};
		const snapshot = new ProjectLintSnapshotExecution({ execution: this._options, request });
		const execution = snapshot.run();
		this.enforce_miss_limit(this._options.stage_timer.cache_statistics());
		const test_target_links = this.cached_test_links(execution);
		this._options.stage_timer.measure("startup.complete-cache-write", () =>
			prepared.cache.write_execution(execution.report, test_target_links),
		);
		return {
			report: execution.report,
			test_target_links,
			source_filter_check: new FilterCheckState({ kind: "skipped", differences: [], files_checked: 0 }),
		};
	}

	/** Responsibilities: _cache miss percentage_. **/
	private miss_percent(statistics: readonly CacheStatistic[]): number {
		const math_adapter = new MathAdapter();
		const file_cache = statistics.find((statistic) => statistic.cache_name === FILE_ANALYSIS_CACHE_NAME);
		if (file_cache === undefined) {
			return 0;
		}
		const lookups = file_cache.hits + file_cache.misses;
		if (lookups === 0) {
			return 0;
		}
		return math_adapter.ceil((file_cache.misses * 100) / lookups);
	}

	/** Responsibilities: _cache miss limit enforcement_. **/
	private enforce_miss_limit(statistics: readonly CacheStatistic[]): void {
		const { cache_miss_usage } = this._options.options.task;
		if (cache_miss_usage === 101) {
			return;
		}
		const miss_percentage = this.miss_percent(statistics);
		if (miss_percentage > cache_miss_usage) {
			throw new Error(
				`Cache miss usage ${miss_percentage}% exceeds the configured maximum of ${cache_miss_usage}%; cache was not written.`,
			);
		}
	}

	/** Responsibilities: _cache execution setup_. **/
	public constructor(options: ProjectLintExecutionOptions) {
		this._options = options;
		this._project_root = options.options.project.root;
	}

	/** Responsibilities: _complete cache execution_. **/
	public run(): ProjectLintExecutionResult {
		const preparer = this.cache_preparer();
		const prepared = preparer.complete_cache();
		const cached_result = this._options.stage_timer.measure("startup.complete-cache-read", () =>
			prepared.cache.cached_execution(),
		);
		this._options.stage_timer.cache_lookup({
			cache_name: "Complete lint result",
			hit: cached_result.available,
			file: "",
		});
		if (cached_result.available) {
			return {
				report: cached_result.value.report,
				test_target_links: cached_result.value.test_target_links,
				source_filter_check: new FilterCheckState({ kind: "skipped", differences: [], files_checked: 0 }),
			};
		}
		return this.publish_cache_miss(this.prepared_cache_miss(preparer, prepared));
	}
}
