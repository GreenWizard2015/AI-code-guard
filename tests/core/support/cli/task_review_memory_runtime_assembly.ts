import type { CliApplicationRuntimeDependencies } from "src/core/cli_types";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodePathAdapter } from "src/node_path_adapter";
import type { PythonAstProcessLauncherContract } from "src/python_protocols";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { DisabledPythonAstProcessLauncher } from "tests/bridge/ts/core/disabled_python_ast_process_launcher";
import { PROJECT_ROOT } from "tests/core/constants";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";

/** Responsibilities: _process launcher selection_, _runtime dependency assembly_. **/
export class TaskReviewMemoryRuntimeAssembly {
	/** Responsibilities: _disabled Python worker selection_. **/
	private process_launcher(): PythonAstProcessLauncherContract {
		return new DisabledPythonAstProcessLauncher();
	}

	/** Responsibilities: _CLI runtime dependency assembly_. **/
	public dependencies(): CliApplicationRuntimeDependencies {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		return {
			python_process_launcher: this.process_launcher(),
			project_context_adapters: adapter_fixture.adapters(),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(adapter_fixture.adapters().typescript_ast_adapters.typescript),
			reporting_root: PROJECT_ROOT,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		};
	}
}
