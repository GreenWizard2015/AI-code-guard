import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { LintProjectContextCreator } from "src/core/project-context/lint_project_context_creator";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { LintStageTimer } from "src/lint_stage_timer";
import { TypeScriptAstNodeObserverRegistry } from "src/model/type_script_ast_node_observer_registry";
import { ProjectAnalysisIdentity } from "src/project_analysis_identity";
import type { LintProjectContextContract } from "src/shared_services_protocols";
import type {
	ProjectTextSnapshotRequest,
	ProjectTextSnapshotScenarioDependencies,
} from "tests/core/project-context/types";

/** Responsibilities: _snapshot context assembly_, _context creator assembly_. **/
export class ProjectTextSnapshotScenario {
	private readonly _dependencies: ProjectTextSnapshotScenarioDependencies;

	/** Responsibilities: _scenario dependencies_. **/
	public constructor(dependencies: ProjectTextSnapshotScenarioDependencies) {
		this._dependencies = dependencies;
	}

	/** Responsibilities: _context creator assembly_. **/
	public context_creator(): LintProjectContextCreator {
		const { project_context_adapters, file_io, reporting_root } = this._dependencies;
		const analysis_identity = new ProjectAnalysisIdentity(
			file_io,
			project_context_adapters.node_crypto_adapter,
			project_context_adapters.node_path_adapter,
			reporting_root,
		);
		return new LintProjectContextCreator({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			project_context_adapters,
			type_node_adapter: project_context_adapters.typescript_ast_adapters.module_analysis.type_nodes,
			python_ast_parser: this._dependencies.python_ast_parser,
			analysis_identity,
			source_io: this._dependencies.source_io,
			file_io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			map_cache: new SourceFileMapCache(),
			registry_constructor: TypeScriptAstNodeObserverRegistry,
		});
	}

	/** Responsibilities: _project context assembly_. **/
	public lint_context(request: ProjectTextSnapshotRequest): LintProjectContextContract {
		const context_creator = this.context_creator();
		return context_creator.lint_context(
			context_creator.snapshot({
				repo_root: request.repo_root,
				project_files: request.project_files,
				ignore_files: [],
				stage_timer: new LintStageTimer(),
				source_texts: request.source_texts,
				in_memory: false,
				configuration_snapshot_complete: false,
			}),
		);
	}
}
