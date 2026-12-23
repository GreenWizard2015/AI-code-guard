import { resolve } from "node:path";
import type { ProjectContextAdapters } from "src/core/context/types";
import type { LintRunConfiguration } from "src/core/lint_run_configuration";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import type { LintReportOptions } from "src/lint_execution_types";
import { LintStageTimer } from "src/lint_stage_timer";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";

/** Responsibilities: _virtual lint source inventory_, _in-memory report options_. **/
export class InMemoryLintProject<Files extends { [Path in keyof Files]: string } = Record<never, string>> {
	public readonly root = "/virtual/lint-run-project";
	private readonly _files: Files;
	private readonly _source_text_store: Map<string, string>;
	private _sources_initialized = false;
	public readonly _source_texts: ReadonlyMap<string, string>;
	public readonly _source_io: ProjectSourceIOContract;
	public readonly _file_io: InMemoryFileIO;

	/** Responsibilities: _absolute source fixture mapping_. **/
	private absolute_sources(files: Files): Map<string, string> {
		const sources = new Map<string, string>();
		for (const [file, text] of Object.entries(files)) {
			sources.set(resolve(this.root, file), String(text));
		}
		return sources;
	}

	/** Responsibilities: _virtual source snapshot construction_. **/
	public constructor(files: Files, file_io: InMemoryFileIO, project_context_adapters: ProjectContextAdapters) {
		this._files = files;
		const source_text_store = new Map<string, string>();
		this._source_text_store = source_text_store;
		this._source_texts = source_text_store;
		this._source_io = new InMemoryProjectSourceIO(source_text_store, project_context_adapters.node_path_adapter);
		this._file_io = file_io;
	}

	/** Responsibilities: _source fixture initialization_. **/
	public initialize_sources(): void {
		if (this._sources_initialized) {
			return;
		}
		const absolute_sources = this.absolute_sources(this._files);
		for (const [file, text] of absolute_sources) {
			this._source_text_store.set(file, text);
		}
		this._file_io.seed_files(absolute_sources);
		this._sources_initialized = true;
	}

	/** Responsibilities: _lint request preparation_. **/
	public options(
		configuration: LintRunConfiguration,
		ignored_directories: readonly string[] = [],
		entry_files: readonly string[] = [],
	): LintReportOptions {
		const inputs = configuration.input_files(this.root, ignored_directories);
		return {
			repo_root: this.root,
			ignored_directories,
			stage_timer: new LintStageTimer(),
			inputs,
			source_texts: this._source_texts,
			configuration_snapshot_complete: false,
			entry_files,
			project_analysis_enabled: false,
			cache_miss_usage: 101,
			source_filters: {
				check_source_filters: false,
				apply_source_filters: true,
			},
		};
	}
}
