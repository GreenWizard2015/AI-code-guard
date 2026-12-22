import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import type { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import type { LintReportOptions } from "src/lint_execution_types";
import type { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PROJECT_ROOT } from "tests/core/constants";
import { InMemoryLintProject } from "tests/core/lint-run-configuration-project";
import type { ProjectContextAdapterAssemblyAdapterProtocol } from "tests/core/types";

/** Responsibilities: _in-memory diagnostic project setup_, _diagnostic lint configuration_. **/
export class LintRunProjectDiagnosticsFixture<Files extends { [File in keyof Files]: string }> {
	private readonly _configuration: LintRunConfiguration;
	private readonly _project: InMemoryLintProject;

	/** Responsibilities: _diagnostic project initialization_, _adapter assembly_. **/
	public constructor(
		files: Files,
		file_io: InMemoryFileIO,
		ts_source_cache: TypeScriptSourceFileCache,
		adapter_assembly: ProjectContextAdapterAssemblyAdapterProtocol,
	) {
		const project_context_adapters = adapter_assembly.adapters();
		this._project = new InMemoryLintProject(files, file_io, project_context_adapters);
		this._project.initialize_sources();
		this._configuration = new LintRunConfiguration({
			source_io: this._project._source_io,
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: ts_source_cache,
			python_import_index: new PythonImportFileIndex(project_context_adapters.node_path_adapter),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters.typescript_ast_adapters.typescript),
			project_context_adapters,
			reporting_root: PROJECT_ROOT,
		});
	}

	/** Responsibilities: _diagnostic lint configuration access_. **/
	public configuration(): LintRunConfiguration {
		return this._configuration;
	}

	/** Responsibilities: _diagnostic project lint options_. **/
	public options(entry_files: readonly string[]): LintReportOptions {
		return this._project.options(this._configuration, [], entry_files);
	}
}
