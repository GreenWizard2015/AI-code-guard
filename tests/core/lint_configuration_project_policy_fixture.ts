import { NODE_ENV_VARIABLE } from "src/core/constants";
import type { ProjectContextAdapters } from "src/core/context/types";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import type { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import type { LintReportOptions } from "src/lint_execution_types";
import type { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PROJECT_ROOT } from "tests/core/constants";
import { InMemoryLintProject } from "tests/core/lint-run-configuration-project";
import type { ProjectContextAdapterAssemblyAdapterProtocol } from "tests/core/types";

/** Responsibilities: _in-memory project policy_, _environment restoration_. **/
export class LintConfigurationProjectPolicyFixture<Files extends { [Path in keyof Files]: string }> {
	private readonly _previous_environment_present: boolean;
	private readonly _previous_environment_value: string;
	private readonly _project: InMemoryLintProject;
	private readonly _configuration: LintRunConfiguration;
	private readonly _options: LintReportOptions;
	private readonly _adapters: ProjectContextAdapters;

	/** Responsibilities: _project policy scenario setup_. **/
	public constructor(
		files: Files,
		file_io: InMemoryFileIO,
		ts_source_cache: TypeScriptSourceFileCache,
		adapter_assembly: ProjectContextAdapterAssemblyAdapterProtocol,
		entry_files: readonly string[] = [],
	) {
		const previous_environment = process.env[NODE_ENV_VARIABLE];
		this._previous_environment_present = previous_environment !== undefined;
		this._previous_environment_value = previous_environment ?? "";
		process.env[NODE_ENV_VARIABLE] = "production";
		this._adapters = adapter_assembly.adapters();
		this._project = new InMemoryLintProject(files, file_io, this._adapters);
		this._project.initialize_sources();
		this._configuration = new LintRunConfiguration({
			source_io: this._project._source_io,
			file_io: this._project._file_io,
			ts_source_cache: ts_source_cache,
			python_import_index: new PythonImportFileIndex(this._adapters.node_path_adapter),
			worker_url_paths: new WorkerUrlPaths(this._adapters.typescript_ast_adapters.typescript),
			project_context_adapters: this._adapters,
			reporting_root: PROJECT_ROOT,
		});
		this._options = this._project.options(this._configuration, [], entry_files);
	}

	/** Responsibilities: _policy project access_. **/
	public project(): InMemoryLintProject {
		return this._project;
	}

	/** Responsibilities: _policy lint configuration access_. **/
	public configuration(): LintRunConfiguration {
		return this._configuration;
	}

	/** Responsibilities: _policy lint options access_. **/
	public options(): LintReportOptions {
		return this._options;
	}

	/** Responsibilities: _policy scenario cleanup_. **/
	public async close(): Promise<void> {
		try {
			await this._configuration.close_worker_session();
		} finally {
			if (this._previous_environment_present) {
				process.env[NODE_ENV_VARIABLE] = this._previous_environment_value;
			} else {
				delete process.env[NODE_ENV_VARIABLE];
			}
		}
	}
}
