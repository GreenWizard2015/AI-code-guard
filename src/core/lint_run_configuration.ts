import { spawn, spawnSync } from "node:child_process";
import type { TypeScriptSourceFileCacheAdapterProtocol } from "src/core/context/type_script_source_file_cache_types";
import type { ProjectContextAdapters } from "src/core/context/types";
import { LintRunConfigurationAssembly } from "src/core/lint-run/lint_run_configuration_assembly";
import { LintRunStateContext } from "src/core/project-context/lint_run_state_context";
import type { LintRunStateContextContract } from "src/core/project-context/types";
import { NodePythonAstProcessLauncher } from "src/core/python-ast/node_python_ast_process_launcher";
import { TypeScriptAstNodeObserverRegistry } from "src/model/type_script_ast_node_observer_registry";

import type { LintRunConfigurationAssemblyResult } from "src/core/lint-run/types";
import type { LintRunConfigurationOptions } from "src/core/lint-run/types";
import type { WorkerUrlPathsContract } from "src/core/project-source/types";
import type { IOContract } from "src/io/protocols";
import type { LintReportMode, LintReportOptions } from "src/lint_execution_types";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import type { LintAnalysisStage, LintInputFiles, LintRunState } from "src/project_analysis_types";
import type { PythonAstProcessLauncherContract } from "src/python_protocols";
import type { PythonAstWorkerSessionContract } from "src/python_protocols";
import type { LintRunRuntimeContract } from "src/runtime_protocols";
import type { LintExecutionReport } from "src/runtime_types";
import type { ProjectSourceIOContract, PythonImportFileIndexContract } from "src/source_protocols";

/** Responsibilities: _lint input discovery_, _project analysis assembly_. **/
export class LintRunConfiguration implements LintRunRuntimeContract {
	private readonly _source_io: ProjectSourceIOContract;
	private readonly _file_io: IOContract;
	private readonly _assembly_results: Map<string, LintRunConfigurationAssemblyResult>;
	private readonly _process_launchers: Map<string, PythonAstProcessLauncherContract>;
	private readonly _ts_source_cache: TypeScriptSourceFileCacheAdapterProtocol;
	private readonly _python_import_index: PythonImportFileIndexContract;
	private readonly _worker_url_paths: WorkerUrlPathsContract;
	private readonly _registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	private readonly _project_context_adapters: ProjectContextAdapters;
	private readonly _reporting_root: string;

	/** Responsibilities: _lint runtime assembly_. **/
	private assembly_result(): LintRunConfigurationAssemblyResult {
		const existing = this._assembly_results.get("active");
		if (existing !== undefined) {
			return existing;
		}
		const process_launcher = this.active_process_launcher();
		const assembly = new LintRunConfigurationAssembly({
			source_io: this._source_io,
			file_io: this._file_io,
			path_adapter: this._project_context_adapters.node_path_adapter,
			typescript_ast_adapters: this._project_context_adapters.typescript_ast_adapters,
			process_launcher,
			registry_constructor: this._registry_constructor,
			node_runtime_adapter: this._project_context_adapters.node_runtime_adapter,
			python_import_index: this._python_import_index,
			worker_url_paths: this._worker_url_paths,
			reporting_root: this._reporting_root,
		});
		const assembled = assembly.assemble();
		this._assembly_results.set("active", assembled);
		return assembled;
	}

	/** Responsibilities: _active process launcher selection_. **/
	private active_process_launcher(): PythonAstProcessLauncherContract {
		for (const process_launcher of this._process_launchers.values()) {
			return process_launcher;
		}
		throw new Error("Python AST process launcher is not configured.");
	}

	/** Responsibilities: _lint analysis stage_. **/
	private analysis_stage(
		assembled: LintRunConfigurationAssemblyResult,
		state: LintRunState,
		options: LintReportOptions,
	): LintAnalysisStage {
		return {
			state,
			stage_timer: options.stage_timer,
			reporting_root: this._reporting_root,
			context_identity: options.stage_timer.measure("project-analysis-identity", () =>
				assembled.dependencies.analysis_identity.context(state.context.files()),
			),
		};
	}

	/** Responsibilities: _lint state preparation_. **/
	private create_lint_state(
		assembled: LintRunConfigurationAssemblyResult,
		report_options: LintReportOptions,
		mode: LintReportMode,
	): LintRunStateContextContract {
		return new LintRunStateContext({
			report: report_options,
			mode,
			dependencies: {
				selection: {
					input_file_selector: assembled.dependencies.input_file_selector,
					reporting_root: this._reporting_root,
				},
				analysis: {
					python_parser: assembled.worker_lifecycle.parser(),
					ts_source_cache: this._ts_source_cache,
					analysis_identity: assembled.dependencies.analysis_identity,
					project_context_adapters: this._project_context_adapters,
					registry_constructor: this._registry_constructor,
				},
				sources: {
					file_io: assembled.dependencies.file_io,
					source_io: assembled.dependencies.source_io,
					python_import_index: this._python_import_index,
					worker_url_paths: this._worker_url_paths,
				},
			},
		});
	}

	/** Responsibilities: _lint configuration dependencies_. **/
	public constructor(options: LintRunConfigurationOptions) {
		this._source_io = options.source_io;
		this._file_io = options.file_io;
		this._ts_source_cache = options.ts_source_cache;
		this._python_import_index = options.python_import_index;
		this._worker_url_paths = options.worker_url_paths;
		this._project_context_adapters = options.project_context_adapters;
		this._reporting_root = options.reporting_root;
		this._registry_constructor = TypeScriptAstNodeObserverRegistry;
		this._assembly_results = new Map<string, LintRunConfigurationAssemblyResult>();
		this._process_launchers = new Map<string, PythonAstProcessLauncherContract>([
			["active", new NodePythonAstProcessLauncher(spawn, spawnSync)],
		]);
	}

	/** Responsibilities: _Python process launch configuration_. **/
	public configure_process_launcher(process_launcher: PythonAstProcessLauncherContract): void {
		if (this._assembly_results.has("active")) {
			throw new Error("Python AST process launcher is already active.");
		}
		this._process_launchers.clear();
		this._process_launchers.set("active", process_launcher);
	}

	/** Responsibilities: _active Python worker session_. **/
	public active_worker_session(): PythonAstWorkerSessionContract {
		const assembled = this.assembly_result();
		assembled.worker_lifecycle.ensure_active();
		return assembled.worker_lifecycle.session();
	}

	/** Responsibilities: _Python worker session cleanup_. **/
	public async close_worker_session(): Promise<void> {
		const worker_session = this.assembly_result().worker_lifecycle.session();
		if (!worker_session.active()) {
			return;
		}
		await worker_session.close();
	}

	/** Responsibilities: _complete-cache input boundary_. **/
	public input_files(repo_root: string, configured: readonly string[]): LintInputFiles {
		const inputs = this.assembly_result().dependencies.input_file_selector.input_files(repo_root, configured, []);
		return {
			files: [...inputs.files],
			project_files: [...inputs.project_files],
			ignored_files: [...inputs.ignored_files],
			markdown_files: [...inputs.markdown_files],
			ignore_files: [...inputs.ignore_files],
		};
	}

	/** Responsibilities: _creation complete lint reporting_. **/
	public lint_report(options: LintReportOptions, mode: LintReportMode = 0): LintExecutionReport {
		const assembled = this.assembly_result();
		assembled.worker_lifecycle.ensure_active();
		const context = this.create_lint_state(assembled, options, mode);
		const state = context.state();
		const analysis_stage = this.analysis_stage(assembled, state, options);
		const result = assembled.dependencies.lint_run_analysis.collect(analysis_stage);
		return { context: state.context, report: result };
	}
}
