import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { LintReportMode } from "src/lint_execution_types";
import type { LintReportOptions } from "src/lint_execution_types";
import { LintStageTimer } from "src/lint_stage_timer";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import type { FixtureFileEntry } from "tests/core/types";

/** Responsibilities: _fixture source catalog_, _in-memory lint request preparation_. **/
export class FixtureLintRequestBuilder<Files extends { [File in keyof Files]: string }> {
	private readonly _virtual_root: string;
	private readonly _files: Files;
	private readonly _selected_files: readonly string[];
	private readonly _entry_files: readonly string[];

	/** Responsibilities: _fixture source entry validation_. **/
	private file_entries(): FixtureFileEntry[] {
		const entries: FixtureFileEntry[] = [];
		for (const [path, text] of Object.entries(this._files)) {
			if (typeof text !== "string") {
				throw new TypeError("Fixture source text must be a string");
			}
			entries.push({ file: path, text });
		}
		return entries;
	}

	/** Responsibilities: _in-memory lint request initialization_. **/
	public constructor(files: Files, selected_files: readonly string[], entry_files: readonly string[]) {
		this._virtual_root = `/virtual/ai-code-guard-project/${randomUUID()}`;
		this._files = files;
		this._selected_files = selected_files;
		this._entry_files = entry_files;
	}

	/** Responsibilities: _in-memory lint request creation_. **/
	public request(): { options: LintReportOptions; mode: LintReportMode } {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture_entries = this.file_entries();
		const source_files = new Map<string, string>();
		for (const entry of fixture_entries) {
			source_files.set(resolve(this._virtual_root, entry.file), entry.text);
		}
		const project_context_adapters = project_context_adapters_1;
		const source_io = new InMemoryProjectSourceIO(source_files, project_context_adapters.node_path_adapter);
		const entries = [...fixture_entries];
		entries.sort((left, right) => {
			const left_path = resolve(this._virtual_root, left.file);
			const right_path = resolve(this._virtual_root, right.file);
			if (left_path < right_path) {
				return -1;
			}
			if (left_path > right_path) {
				return 1;
			}
			return 0;
		});
		const source_entries = entries.filter((entry) =>
			[".ts", ".tsx", ".mts", ".cts", ".py"].some((extension) => entry.file.endsWith(extension)),
		);
		const markdown_entries = entries.filter((entry) => entry.file.endsWith(".md"));
		const project_paths = source_entries.map((entry) => resolve(this._virtual_root, entry.file));
		const source_texts = new Map<string, string>();
		for (const entry of entries) {
			const path = resolve(this._virtual_root, entry.file);
			source_texts.set(path, source_io.source_text(path));
		}
		const markdown_files = markdown_entries.map((entry) => resolve(this._virtual_root, entry.file));
		const input_entries = [...source_entries, ...markdown_entries];
		const all_paths = new Map<string, string>();
		for (const entry of input_entries) {
			all_paths.set(entry.file, resolve(this._virtual_root, entry.file));
		}
		const selected_paths: string[] = [];
		if (this._selected_files.length === 0) {
			selected_paths.push(...project_paths);
		} else {
			for (const file of this._selected_files) {
				const selected_path = all_paths.get(file);
				if (selected_path !== undefined) {
					selected_paths.push(selected_path);
				}
			}
		}
		return {
			options: {
				repo_root: this._virtual_root,
				ignored_directories: [],
				stage_timer: new LintStageTimer(),
				inputs: {
					files: selected_paths.filter((file) => project_paths.includes(file)),
					project_files: project_paths,
					ignored_files: [],
					markdown_files,
					ignore_files: [],
				},
				source_texts,
				configuration_snapshot_complete: false,
				entry_files: [...this._entry_files],
				project_analysis_enabled: false,
				cache_miss_usage: 101,
				source_filters: {
					check_source_filters: false,
					apply_source_filters: true,
				},
			},
			mode: LintReportMode.IN_MEMORY_PROJECT,
		};
	}
}
