import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { LintProjectContextCreator } from "src/core/project-context/lint_project_context_creator";
import type { LintProjectContextSnapshot } from "src/core/project-context/types";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { TypeScriptAstNodeObserverRegistry } from "src/model/type_script_ast_node_observer_registry";
import { ProjectAnalysisIdentity } from "src/project_analysis_identity";
import type { ProjectContextPathInventoryScenarioDependencies } from "tests/core/project-context/types";

/** Responsibilities: _project context snapshot inputs_, _snapshot mutation scenarios_. **/
export class ProjectContextPathInventoryScenario {
	private readonly _root: string;
	private readonly _file: string;
	private readonly _runtime_module: string;
	private readonly _late_file: string;
	private readonly _live_texts: Map<string, string>;
	private readonly _dependencies: ProjectContextPathInventoryScenarioDependencies;

	/** Responsibilities: _context project source IO_. **/
	private source_io(): InMemoryProjectSourceIO {
		return new InMemoryProjectSourceIO(this._live_texts, this._dependencies.path_adapter);
	}

	/** Responsibilities: _context analysis identity_. **/
	private analysis_identity(): ProjectAnalysisIdentity {
		const { file_io } = this._dependencies;
		const { node_crypto_adapter, node_path_adapter } = this._dependencies.project_context_adapters;
		return new ProjectAnalysisIdentity(file_io, node_crypto_adapter, node_path_adapter, process.cwd());
	}

	/** Responsibilities: _path inventory scenario initialization_. **/
	public constructor(dependencies: ProjectContextPathInventoryScenarioDependencies) {
		this._dependencies = dependencies;
		this._root = "/virtual/immutable-module-snapshot";
		this._file = `${this._root}/source.ts`;
		this._runtime_module = `${this._root}/runtime.mjs`;
		this._late_file = `${this._root}/late-added.ts`;
		this._live_texts = new Map([
			[this._file, "export const value = 1;\n"],
			[this._runtime_module, "export const runtime = 1;\n"],
		]);
	}

	/** Responsibilities: _project context creator_. **/
	public context_creator(): LintProjectContextCreator {
		const { project_context_adapters } = this._dependencies;
		return new LintProjectContextCreator({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			project_context_adapters,
			type_node_adapter: project_context_adapters.typescript_ast_adapters.module_analysis.type_nodes,
			python_ast_parser: this._dependencies.test_fixture.python_ast_data(),
			analysis_identity: this.analysis_identity(),
			source_io: this.source_io(),
			file_io: this._dependencies.file_io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			map_cache: new SourceFileMapCache(),
			registry_constructor: TypeScriptAstNodeObserverRegistry,
		});
	}

	/** Responsibilities: _context snapshot_. **/
	public context_snapshot(context_creator: LintProjectContextCreator): LintProjectContextSnapshot {
		return context_creator.snapshot({
			repo_root: this._root,
			project_files: [this._file],
			ignore_files: [],
			stage_timer: this._dependencies.test_fixture.stage_timer(),
			source_texts: new Map(),
			in_memory: false,
			configuration_snapshot_complete: false,
		});
	}

	/** Responsibilities: _runtime module path_. **/
	public runtime_module_path(): string {
		return this._runtime_module;
	}

	/** Responsibilities: _project source file path_. **/
	public source_file_path(): string {
		return this._file;
	}

	/** Responsibilities: _project root path_. **/
	public root_path(): string {
		return this._root;
	}

	/** Responsibilities: _runtime module source mutation_. **/
	public change_runtime_module_text(): void {
		this._live_texts.set(this._runtime_module, "export const runtime = 2;\n");
	}

	/** Responsibilities: _late source path addition_. **/
	public add_late_file(): void {
		this._live_texts.set(this._late_file, "export const late = true;\n");
	}
}
