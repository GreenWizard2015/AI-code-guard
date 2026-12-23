import { ProjectSourceScanner } from "src/core/project-source/project_source_scanner";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import type { UnusedCode } from "src/core/project-source/unused_code";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import type { ProjectSourceOptions } from "src/model_types";
import { NodePathAdapter } from "src/node_path_adapter";
import type { ViolationContract } from "src/reporting_protocols";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import type { TestFixture } from "tests/core/test-fixture";

/** Responsibilities: _virtual source scanner_, _unused declaration results_. **/
export class UnusedCodeFixture {
	private readonly _fixture: TestFixture;
	private readonly _unused_code: UnusedCode;

	/** Responsibilities: _fixture dependency initialization_. **/
	public constructor(fixture: TestFixture, unused_code: UnusedCode) {
		this._fixture = fixture;
		this._unused_code = unused_code;
	}

	/** Responsibilities: _unused-source result collection_. **/
	public collect<Files extends { [Path in keyof Files]: string }>(
		files: Files,
		entry_files: readonly string[] = [],
	): ViolationContract[] {
		return this._fixture._project_source.with_in_memory_project(
			files,
			({ root, context, files: paths }) => {
				const adapter_set = new TypeScriptAstAdapters();
				const typescript_ast_adapters = adapter_set.dependencies();
				const options: ProjectSourceOptions = {
					reporting_root: PROJECT_ROOT,
					context_state: { available: true, value: context },
					entry_files,
					path_adapter: new NodePathAdapter(),
					typescript_ast_adapters,
				};
				const worker_url_paths_adapter_set_1 = new TypeScriptAstAdapters();
				const worker_url_paths_adapter_bundle_1 = worker_url_paths_adapter_set_1.dependencies();
				const worker_url_paths_typescript_1 = worker_url_paths_adapter_bundle_1.typescript;
				const scanner = new ProjectSourceScanner(
					root,
					options,
					new SourceFileMapCache(),
					new PythonImportFileIndex(new NodePathAdapter()),
					new WorkerUrlPaths(worker_url_paths_typescript_1),
				);
				return this._unused_code.collect_scanner_violations(root, scanner, [...paths]);
			},
			new Map(),
		);
	}
}
