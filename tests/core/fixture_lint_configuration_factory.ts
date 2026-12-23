import type { ProjectContextAdapters } from "src/core/context/types";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";

/** Responsibilities: _fixture adapter ownership_, _lint configuration assembly_. **/
export class FixtureLintConfigurationFactory {
	private readonly _adapters: ProjectContextAdapters;

	/** Responsibilities: _fixture adapter binding_. **/
	public constructor(adapters: ProjectContextAdapters) {
		this._adapters = adapters;
	}

	/** Responsibilities: _isolated lint configuration creation_. **/
	public create(): LintRunConfiguration {
		return new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(this._adapters.node_path_adapter),
			worker_url_paths: new WorkerUrlPaths(this._adapters.typescript_ast_adapters.typescript),
			project_context_adapters: this._adapters,
			reporting_root: process.cwd(),
		});
	}
}
