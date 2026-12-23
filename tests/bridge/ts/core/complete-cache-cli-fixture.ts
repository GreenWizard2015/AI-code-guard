import { join } from "node:path";
import type { TypeScriptSourceFileCacheAdapterProtocol } from "src/core/context/type_script_source_file_cache_types";
import type { ProjectContextAdapters } from "src/core/context/types";
import { ProjectLintExecution } from "src/core/lint-run/project_lint_execution";
import type { ProjectLintExecutionOptions } from "src/core/lint-run/types";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import type { FileMetadata } from "src/io/protocols";
import type { LintStageTimer } from "src/lint_stage_timer";
import { LintStageTimer as StageTimer } from "src/lint_stage_timer";
import type { ViolationContract } from "src/reporting_protocols";
import type { PythonImportFileIndexContract } from "src/source_protocols";
import type { CliOptions } from "src/task_types";
import type { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { CompleteCacheFixture } from "tests/bridge/ts/core/complete-cache-fixture";
import type { CompleteCacheCryptoAdapterProtocol } from "tests/bridge/ts/core/types";
import type { StableMetadataSourceEdit } from "tests/bridge/ts/core/types";
import { PROJECT_ROOT } from "tests/core/constants";
import type { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";

/** Responsibilities: _cache CLI execution_, _worker lifecycle_. **/
export class CompleteCacheCliFixture {
	private readonly _project_fixture: CompleteCacheFixture;
	private readonly _configuration: LintRunConfiguration;
	private readonly _project_context_adapters: ProjectContextAdapters;

	/** Responsibilities: _complete-cache cryptographic dependencies_. **/
	private complete_cache_crypto_adapter(): CompleteCacheCryptoAdapterProtocol {
		const crypto = this._project_context_adapters.node_crypto_adapter;
		const unique_token = this._project_context_adapters.unique_token_adapter;
		return {
			digest_text: (parts) => crypto.digest_text(parts),
			digest_bytes: (parts) => crypto.digest_bytes(parts),
			unique_token: () => unique_token.unique_token(),
		};
	}

	/** Responsibilities: _CLI test environment initialization_. **/
	public constructor(
		file_io: InMemoryFileIO,
		source_file_cache: TypeScriptSourceFileCacheAdapterProtocol,
		python_import_file_index: PythonImportFileIndexContract,
		project_context_adapter_fixture: ProjectContextAdapterFixture,
	) {
		const project_context_adapters_1 = project_context_adapter_fixture.adapters();
		this._project_context_adapters = project_context_adapters_1;
		this._project_fixture = new CompleteCacheFixture(
			file_io,
			this._project_context_adapters.node_path_adapter,
			this.complete_cache_crypto_adapter(),
			this._project_context_adapters.typescript_ast_adapters.typescript,
		);
		const worker_url_paths = new WorkerUrlPaths(this._project_context_adapters.typescript_ast_adapters.typescript);
		this._configuration = new LintRunConfiguration({
			source_io: this._project_fixture._source_io,
			file_io: this._project_fixture._file_io,
			ts_source_cache: source_file_cache,
			python_import_index: python_import_file_index,
			worker_url_paths: worker_url_paths,
			project_context_adapters: this._project_context_adapters,
			reporting_root: PROJECT_ROOT,
		});
	}

	/** Responsibilities: _execution dependency assembly_. **/
	public execution_options(stage_timer: LintStageTimer, agent_report = false): ProjectLintExecutionOptions {
		let options: CliOptions = this._project_fixture._options;
		if (agent_report) {
			options = {
				...options,
				task: { ...options.task, agent_mode: { package_count: 1, test_target_links: [], recommend_agents: false } },
			};
		}
		return {
			file_io: this._project_fixture._file_io,
			source_io: this._project_fixture._source_io,
			analysis_identity: this._project_fixture._analysis_identity,
			options,
			stage_timer,
			lint_run_factory: this._configuration,
			project_context_adapters: this._project_context_adapters,
			typescript_ast_adapters: this._project_context_adapters.typescript_ast_adapters,
		};
	}

	/** Responsibilities: _cache miss execution options_. **/
	public execution_options_with_miss_limit(
		stage_timer: LintStageTimer,
		allowed_misses: number,
	): ProjectLintExecutionOptions {
		const execution_options = this.execution_options(stage_timer);
		return {
			...execution_options,
			options: {
				...execution_options.options,
				task: { ...execution_options.options.task, cache_miss_usage: allowed_misses },
			},
		};
	}

	/** Responsibilities: _cache execution timing_. **/
	public stage_timer(): LintStageTimer {
		return new StageTimer();
	}

	/** Responsibilities: _complete cache record visibility_. **/
	public cache_record_exists(): boolean {
		const cache_file = join(
			this._project_fixture.root,
			".ai-code-guard",
			"cache",
			"lint-execution",
			"lint-result.json",
		);
		return this._project_fixture._file_io.path_is_file(cache_file);
	}

	/** Responsibilities: _file cache record count_. **/
	public file_cache_record_count(): number {
		const cache_directory = join(this._project_fixture.root, ".ai-code-guard", "cache", "file");
		if (!this._project_fixture._file_io.path_is_directory(cache_directory)) {
			return 0;
		}
		return this._project_fixture._file_io.list_files(cache_directory).filter((file) => file.endsWith(".json")).length;
	}

	/** Responsibilities: _complete-cache test source_. **/
	public set_source(text: string): void {
		this._project_fixture.write_source(this._project_fixture._file, text);
	}

	/** Responsibilities: _multi-file cache fixture setup_. **/
	public add_project_sources(count: number): void {
		for (let index = 0; index < count; index += 1) {
			const file = join(this._project_fixture.root, `additional-${index}.ts`);
			this._project_fixture.add_project_source(file, `export const value_${index} = ${index};\n`);
		}
	}

	/** Responsibilities: _additional source replacement_. **/
	public set_additional_source(index: number, text: string): void {
		const file = join(this._project_fixture.root, `additional-${index}.ts`);
		this._project_fixture.write_source(file, text);
	}

	/** Responsibilities: _small edit cache threshold_. **/
	public small_edit_cache_limit_result(stage_timer: LintStageTimer): {
		failure_message: string;
		file_cache_counts: { hits: number; misses: number };
		cache_record_exists: boolean;
	} {
		this.add_project_sources(10);
		const initial_execution = new ProjectLintExecution(this.execution_options(new StageTimer()));
		initial_execution.run();
		this.set_source("export const value = 2;\n");
		let failure_message = "";
		try {
			const limited_execution = new ProjectLintExecution(this.execution_options_with_miss_limit(stage_timer, 10));
			limited_execution.run();
		} catch (error) {
			failure_message = String(error);
		}
		const file_cache = stage_timer.cache_statistics().find((statistic) => statistic.cache_name === "File analysis");
		let file_cache_counts = { hits: 0, misses: 0 };
		if (file_cache !== undefined) {
			file_cache_counts = { hits: file_cache.hits, misses: file_cache.misses };
		}
		return { failure_message, file_cache_counts, cache_record_exists: this.cache_record_exists() };
	}

	/** Responsibilities: _stable source metadata editing_. **/
	public set_source_preserving_metadata(text: string): void {
		const source_file = this._project_fixture._file;
		this._project_fixture._file_io.preserve_metadata(source_file);
		this._project_fixture.write_source(source_file, text);
	}

	/** Responsibilities: _source file metadata inspection_. **/
	public source_metadata(): FileMetadata {
		return this._project_fixture._file_io.file(this._project_fixture._file).metadata();
	}

	/** Responsibilities: _cache source invalidation_. **/
	public edit_source_after_cold_cache(stage_timer: LintStageTimer): StableMetadataSourceEdit {
		this.set_source("export const value = 1;\n");
		const cold_execution = new ProjectLintExecution(this.execution_options(new StageTimer()));
		cold_execution.run();
		const before = this.source_metadata();
		this.set_source_preserving_metadata("export const value = ; \n");
		const changed_execution = new ProjectLintExecution(this.execution_options(stage_timer));
		const result = changed_execution.run();
		const after = this.source_metadata();
		const violations = result.report.violations;
		const stages = stage_timer.durations().map((stage) => stage.name);
		return {
			metadata_unchanged: JSON.stringify(before) === JSON.stringify(after),
			recomputed: stages.includes("startup"),
			has_parse_error: violations.some((item) => item.rule_id() === "parse-error"),
		};
	}

	/** Responsibilities: _worker environment cleanup_. **/
	public async close(): Promise<void> {
		await this._configuration.close_worker_session();
	}

	/** Responsibilities: _diagnostic result signatures_. **/
	public diagnostic_signatures(violations: readonly ViolationContract[]): string {
		return JSON.stringify(
			violations.map((item) => [
				item.file(),
				item.line(),
				item.message(),
				item.hint(),
				item.rule_id(),
				item.scope_category(),
			]),
		);
	}

	/** Responsibilities: _complete cached diagnostic fields_. **/
	public diagnostic_values(violations: readonly ViolationContract[]): {
		file: string;
		line: number;
		message: string;
		hint: string;
		rule_id: string;
		scope_category: "file" | "folder" | "project";
	}[] {
		return violations.map((item) => ({
			file: item.file(),
			line: item.line(),
			message: item.message(),
			hint: item.hint(),
			rule_id: item.rule_id(),
			scope_category: item.scope_category(),
		}));
	}
}
