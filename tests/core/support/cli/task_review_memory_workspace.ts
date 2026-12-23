import { join } from "node:path";
import { CliApplication } from "src/core/cli_application";
import type { CliApplicationRuntimeDependencies } from "src/core/cli_types";
import { NODE_ENV_VARIABLE } from "src/core/constants";
import { CommandLineOptions } from "src/core/support/cli/command_line_options";
import type { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { LintStageTimer } from "src/lint_stage_timer";
import { NodePathAdapter } from "src/node_path_adapter";
import type { ProjectSourceOverlayIOContract } from "src/source_protocols";
import type { CliOptions } from "src/task_types";
import type { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import type { TaskReviewIgnoredSourceResult } from "tests/bridge/ts/core/types";
import { TaskReviewMemoryRuntimeAssembly } from "tests/core/support/cli/task_review_memory_runtime_assembly";

/** Responsibilities: _CLI workspace_, _report retrieval_. **/
export class TaskReviewMemoryWorkspace {
	public readonly _root: string;
	public readonly _io: InMemoryFileIO;
	public readonly _source_texts: Map<string, string>;
	public readonly _source_io: InMemoryProjectSourceIO;
	private _environment_was_set = false;
	private _previous_environment = "";

	/** Responsibilities: _CLI runtime dependency creation_. **/
	private runtime_dependencies(): CliApplicationRuntimeDependencies {
		const runtime_assembly = new TaskReviewMemoryRuntimeAssembly();
		return runtime_assembly.dependencies();
	}

	/** Responsibilities: _persistent cache file snapshot_. **/
	private cache_files(directory: string, cache_root: string): string[] {
		const files: string[] = [];
		for (const entry of this._io.list_entries(directory)) {
			const path = join(directory, entry.name);
			if (entry.is_directory) {
				files.push(...this.cache_files(path, cache_root));
			} else if (entry.is_file) {
				files.push(`${path.slice(cache_root.length)}\u0000${this._io.file(path).file_text()}`);
			}
		}
		return files;
	}

	/** Responsibilities: _virtual CLI workspace state_. **/
	public constructor(
		root: string,
		io: InMemoryFileIO,
		source_texts: Map<string, string>,
		source_io: InMemoryProjectSourceIO,
	) {
		this._root = root;
		this._io = io;
		this._source_texts = source_texts;
		this._source_io = source_io;
	}

	/** Responsibilities: _CLI application access_. **/
	public cli(): CliApplication {
		return new CliApplication(this._io, this._source_io, this.runtime_dependencies());
	}

	/** Responsibilities: _custom source CLI application_. **/
	public cli_with_source_io(source_io: ProjectSourceOverlayIOContract): CliApplication {
		return new CliApplication(this._io, source_io, this.runtime_dependencies());
	}

	/** Responsibilities: _lint stage timing_. **/
	public stage_timer(): LintStageTimer {
		return new LintStageTimer();
	}

	/** Responsibilities: _in-memory report retrieval_. **/
	public report(): string {
		return this._io.file(join(this._root, ".ai-code-guard", "report.md")).file_text();
	}

	/** Responsibilities: _persistent cache state_. **/
	public cache_snapshot(): string[] {
		const cache_root = join(this._root, ".ai-code-guard", "cache");
		if (!this._io.file(cache_root).path_exists()) {
			return [];
		}
		return this.cache_files(cache_root, cache_root).sort();
	}

	/** Responsibilities: _production test environment_. **/
	public enter_production(): void {
		this._environment_was_set = process.env[NODE_ENV_VARIABLE] !== undefined;
		this._previous_environment = process.env[NODE_ENV_VARIABLE] ?? "";
		process.env[NODE_ENV_VARIABLE] = "production";
	}

	/** Responsibilities: _process environment restoration_. **/
	public restore_environment(): void {
		if (this._environment_was_set) {
			process.env[NODE_ENV_VARIABLE] = this._previous_environment;
			return;
		}
		delete process.env[NODE_ENV_VARIABLE];
	}

	/** Responsibilities: _virtual CLI execution_. **/
	public run_cli(arguments_list: string[]): ReturnType<CliApplication["run_project"]> {
		const parser = new CommandLineOptions(["node", "cli.ts", ...arguments_list], new NodePathAdapter());
		return this.cli().run_project(parser.value(), this.stage_timer());
	}

	/** Responsibilities: _ignored source CLI behavior_. **/
	public async run_cli_ignoring_source(
		options: CliOptions,
		ignored_source: string,
		source_text: string,
	): Promise<TaskReviewIgnoredSourceResult> {
		this._source_texts.set(ignored_source, source_text);
		this._io.seed_files(new Map([[ignored_source, source_text]]));
		const ignore_arguments = options.project.ignored_directories.flatMap((directory) => ["--ignore-dir", directory]);
		const result = await this.run_cli(["--root", options.project.root, ...ignore_arguments]);
		const review_failed = result.review_failed;
		const first_package_path = join(this._root, ".ai-code-guard", "agent-tasks", "agent-01.md");
		const report_path = join(this._root, ".ai-code-guard", "report.md");
		const first_package = this._io.file(first_package_path);
		const report = this._io.file(report_path);
		let ignored_source_reported = false;
		if (first_package.path_exists()) {
			ignored_source_reported = first_package.file_text().includes(ignored_source);
		}
		return {
			review_failed,
			ignored_source_reported,
			report_written: report.path_exists(),
		};
	}

	/** Responsibilities: _CLI option values_. **/
	public cli_options(
		skip_review: boolean,
		force_review: boolean,
		review_agent: CliOptions["review"]["review_agent"],
	): CliOptions {
		return {
			project: { root: this._root, ignored_directories: [], entry_files: [] },
			review: { skip_review, force_review, review_agent, review_stages: [] },
			task: {
				batch_size: 10,
				agent_mode: { package_count: 0, test_target_links: [], recommend_agents: false },
				cache_miss_usage: 101,
			},
			source_filter: { check_source_filters: false },
		};
	}
}
