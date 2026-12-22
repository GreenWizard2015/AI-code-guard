import { spawn, spawnSync } from "node:child_process";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";

import type { ProjectContextAdapters } from "src/core/context/types";
import { NodePythonAstProcessLauncher } from "src/core/python-ast/node_python_ast_process_launcher";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PROJECT_ROOT } from "tests/core/constants";
import { InMemoryLintProject } from "tests/core/lint-run-configuration-project";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import type { WorkerLeaseProjectResult } from "tests/e2e/core/support/types";

/** Responsibilities: _Python worker lease scenario_, _project-context adapter preparation_, _project setup_. **/
export class ProjectLintSessionWorkerLeaseScenario {
	/** Responsibilities: _project context adapter preparation_. **/
	public project_context_adapters(): ProjectContextAdapters {
		const assembly = new ProjectContextAdapterAssembly();
		return assembly.adapters();
	}

	/** Responsibilities: _Python project configuration_. **/
	public create(source_file: string, source: string): WorkerLeaseProjectResult {
		const project_context_adapters = this.project_context_adapters();
		const project_files = { [source_file]: source };
		const project = new InMemoryLintProject(project_files, new InMemoryFileIO(), project_context_adapters);
		project.initialize_sources();
		const worker_url_paths_adapter_set_1 = new TypeScriptAstAdapters();
		const worker_url_paths_adapter_bundle_1 = worker_url_paths_adapter_set_1.dependencies();
		const worker_url_paths_typescript_1 = worker_url_paths_adapter_bundle_1.typescript;
		const configuration_options = {
			source_io: project._source_io,
			file_io: project._file_io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(project_context_adapters.node_path_adapter),
			worker_url_paths: new WorkerUrlPaths(worker_url_paths_typescript_1),
			project_context_adapters,
			reporting_root: PROJECT_ROOT,
		};
		return {
			project,
			configuration_options,
			process_launcher: new NodePythonAstProcessLauncher(spawn, spawnSync),
		};
	}
}
