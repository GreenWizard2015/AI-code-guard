
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";

import type { ProjectContextAdapterAssemblyAdapterProtocol } from "tests/core/types";
import { PROJECT_ROOT } from "tests/core/constants";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { NODE_ENV_VARIABLE } from "src/core/constants";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { LintProjectContextCreator } from "src/core/project-context/lint_project_context_creator";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { PythonAstData } from "src/core/python-ast/python_ast_data";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { LintStageTimer } from "src/lint_stage_timer";
import { TypeScriptAstNodeObserverRegistry } from "src/model/type_script_ast_node_observer_registry";
import { ProjectAnalysisIdentity } from "src/project_analysis_identity";
import type { LintProjectContextContract } from "src/shared_services_protocols";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { ProjectSourceAnalysisOptionsFixture } from "tests/core/project_source_analysis_options_fixture";
import type { CallableProjectSourceAction, CallablePythonAstWorkerProvider, Fixture } from "tests/core/types";
import type ts from "typescript";

/** Responsibilities: _in-memory project contexts_, _source graph fixtures_. **/
export class ProjectSourceFixture {
	private readonly _python_ast_worker_provider: CallablePythonAstWorkerProvider;
	private readonly _adapter_assembly: ProjectContextAdapterAssemblyAdapterProtocol;
	private readonly placement_fixture_prefix = "module-placement-";

	/** Responsibilities: _source graph fixture initialization_. **/
	public constructor(
		worker_provider: CallablePythonAstWorkerProvider,
		adapter_assembly: ProjectContextAdapterAssemblyAdapterProtocol,
	) {
		this._python_ast_worker_provider = worker_provider;
		this._adapter_assembly = adapter_assembly;
	}

	/** Responsibilities: _in-memory project context creation_, _Python worker reuse_. **/
	public with_in_memory_project<Result, Files extends { [Path in keyof Files]: string }>(
		files: Files,
		callback: CallableProjectSourceAction<Result>,
		configuration_overrides: ReadonlyMap<string, string>,
	): Result {
		const project_context_adapters_1 = this._adapter_assembly.adapters();
		const root = `/virtual/ai-code-guard-project/${randomUUID()}`;
		const project_context_adapters = project_context_adapters_1;
		const source_texts = new Map<string, string>();
		for (const [file, text] of Object.entries(files)) {
			source_texts.set(resolve(root, file), String(text));
		}
		const source_paths = [...source_texts.keys()];
		const project_files = source_paths.filter((file) =>
			[".ts", ".tsx", ".py"].some((extension) => file.endsWith(extension)),
		);
		const stage_timer = new LintStageTimer();
		const project_texts = new Map(source_texts);
		for (const [file, text] of configuration_overrides) {
			project_texts.set(resolve(root, file), text);
		}
		const file_io = new InMemoryFileIO();
		file_io.seed_files(project_texts);
		const analysis_identity = new ProjectAnalysisIdentity(
			file_io,
			project_context_adapters.node_crypto_adapter,
			project_context_adapters.node_path_adapter,
			PROJECT_ROOT,
		);
		const context_factory = new LintProjectContextCreator({
			project_context_adapters,
			type_node_adapter: project_context_adapters.typescript_ast_adapters.module_analysis.type_nodes,
			python_ast_parser: new PythonAstData({
				worker: this._python_ast_worker_provider(),
				analysis_identity: analysis_identity,
				default_stage_timer: stage_timer,
				split_batch_enabled: true,
				file_io: file_io,
				cache_enabled: process.env[NODE_ENV_VARIABLE] !== "test",
				path_adapter: project_context_adapters.node_path_adapter,
				crypto_adapter: project_context_adapters.node_crypto_adapter,
				unique_token_adapter: project_context_adapters.unique_token_adapter,
			}),
			analysis_identity,
					source_io: new InMemoryProjectSourceIO(source_texts, project_context_adapters.node_path_adapter),
			file_io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			map_cache: new SourceFileMapCache(),
			registry_constructor: TypeScriptAstNodeObserverRegistry,
		});
		const context = context_factory.lint_context(
			context_factory.snapshot({
				repo_root: root,
				project_files: project_files,
				ignore_files: [],
				stage_timer: stage_timer,
				source_texts: project_texts,
				in_memory: true,
				configuration_snapshot_complete: false,
			}),
		);
		return callback({
			root,
			context,
			files: project_files,
			source_texts: project_texts,
			stage_timer,
		});
	}

	/** Responsibilities: _project TypeScript ASTs_. **/
	public typescript_source_files(context: LintProjectContextContract): Map<string, ts.SourceFile> {
		return new Map(
			context
				.files()
				.filter((source) => source.language === "typescript")
				.map((source) => [source.absolute_path, source.typescript_ast.source_file_node()] as const),
		);
	}

	/** Responsibilities: _source scanner fixture assembly_. **/
	public source_scanner_fixture<Files extends { [Path in keyof Files]: string }>(
		files: Files,
		entry_files: readonly string[] = [],
	): { root: string; scanner: ReturnType<ProjectSourceAnalysisOptionsFixture["scanner"]>; files: string[] } {
		const project_context_adapters_1 = this._adapter_assembly.adapters();
		const project_context_adapters = project_context_adapters_1;
		const path_adapter = project_context_adapters.node_path_adapter;
		return this.with_in_memory_project(
			files,
				({ root, context, files: project_files }) => {
					const worker_url_paths_adapter_set_1 = new TypeScriptAstAdapters();
					const worker_url_paths_adapter_bundle_1 = worker_url_paths_adapter_set_1.dependencies();
					const worker_url_paths_typescript_1 = worker_url_paths_adapter_bundle_1.typescript;
					const source_options = new ProjectSourceAnalysisOptionsFixture(
					root,
					project_files,
					context,
					new Set(),
					{ virtual_project: true, files: project_files },
					new SourceFileMapCache(),
					new PythonImportFileIndex(path_adapter),
					new WorkerUrlPaths(worker_url_paths_typescript_1),
					new InMemoryFileIO(),
					path_adapter,
					project_context_adapters.typescript_ast_adapters,
					entry_files,
					);
					return { root, scanner: source_options.scanner(), files: [...project_files] };
				},
			new Map(),
		);
	}

	/** Responsibilities: _source analysis options_. **/
	public project_source_analysis_options(
		fixture: Fixture,
		context: LintProjectContextContract,
		ignored_files: ReadonlySet<string>,
	): ReturnType<ProjectSourceAnalysisOptionsFixture["options"]> {
		const project_context_adapters = this._adapter_assembly.adapters();
		const adapters = project_context_adapters;
		const path_adapter = adapters.node_path_adapter;
		const ast_adapters = adapters.typescript_ast_adapters;
		const worker_url_paths_adapter_set_2 = new TypeScriptAstAdapters();
		const worker_url_paths_adapter_bundle_2 = worker_url_paths_adapter_set_2.dependencies();
		const worker_url_paths_typescript_2 = worker_url_paths_adapter_bundle_2.typescript;
		const options_fixture = new ProjectSourceAnalysisOptionsFixture(
			fixture.root,
			fixture.paths,
			context,
			ignored_files,
			{ virtual_project: true, files: fixture.paths },
			new SourceFileMapCache(),
			new PythonImportFileIndex(path_adapter),
			new WorkerUrlPaths(worker_url_paths_typescript_2),
			new InMemoryFileIO(),
			path_adapter,
			ast_adapters,
		);
		return options_fixture.options();
	}

	/** Responsibilities: _virtual source snapshot creation_. **/
	public fixture<Files extends { [Path in keyof Files]: string }>(files: Files): Fixture {
		const root = resolve(`/virtual/${this.placement_fixture_prefix}${randomUUID()}`);
		const source_texts = new Map<string, string>();
		for (const [file, text] of Object.entries(files)) {
			source_texts.set(resolve(root, file), String(text));
		}
		return { root, paths: [...source_texts.keys()], source_texts };
	}
}
