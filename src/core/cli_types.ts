import type { TypeScriptSourceFileCacheAdapterProtocol } from "src/core/context/type_script_source_file_cache_types";
import type { ProjectContextAdapters } from "src/core/context/types";
import type { ProjectLintExecutionResult } from "src/core/lint-run/types";
import type { WorkerUrlPathsContract } from "src/core/project-source/types";
import type { IOContract } from "src/io/protocols";
import type { FilterCheckStateContract } from "src/lint_execution_types";
import type {
	NodeCryptoAdapterProtocol,
	NodePathAdapterProtocol,
	NodeRuntimeAdapterProtocol,
	NodeUniqueTokenAdapterProtocol,
} from "src/node_adapter_protocols";
import type { LintRunResult } from "src/project_analysis_types";
import type { PythonAstProcessLauncherContract } from "src/python_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { PythonImportFileIndexContract } from "src/source_protocols";
import type { TaskReportingContract } from "src/task_protocols";
import type { CliOptions, LintExitStatus, TestTargetLink } from "src/task_types";

/** Responsibilities: _review publisher construction dependencies_. **/
export type CliReviewPublisherDependencies = {
	file_io: IOContract;
	path_adapter: NodePathAdapterProtocol;
	reporting_root: string;
	crypto_adapter: NodeCryptoAdapterProtocol;
	unique_token_adapter: NodeUniqueTokenAdapterProtocol;
	node_runtime_adapter: NodeRuntimeAdapterProtocol;
};

export type CliApplicationRuntimeDependencies = {
	readonly python_process_launcher: PythonAstProcessLauncherContract;
	readonly project_context_adapters: ProjectContextAdapters;
	readonly ts_source_cache: TypeScriptSourceFileCacheAdapterProtocol;
	readonly python_import_index: PythonImportFileIndexContract;
	readonly worker_url_paths: WorkerUrlPathsContract;
	readonly reporting_root: string;
	readonly node_runtime_adapter: NodeRuntimeAdapterProtocol;
};

/** Responsibilities: _CLI project execution_. **/
export interface CliProjectRunnerContract {
	run_project(options: CliOptions, stage_timer: LintStageTimerContract): Promise<LintExitStatus>;
}

export type CliProjectRunContext = {
	options: CliOptions;
	stage_timer: LintStageTimerContract;
};

export type CliProjectResultContext = {
	options: CliOptions;
	stage_timer: LintStageTimerContract;
	report: ProjectLintExecutionResult;
};

export type CliProjectReportContext = {
	options: CliOptions;
	report: LintRunResult;
	stage_timer: LintStageTimerContract;
	task_reporting: TaskReportingContract;
	test_target_links: readonly TestTargetLink[];
	source_filter_check: FilterCheckStateContract;
};

export type CallableCliProjectReportOutput = (context: CliProjectReportContext) => void;

export type CallableCliProjectReview = (context: CliProjectResultContext) => Promise<boolean>;

/** Responsibilities: _CLI lint diagnostics_, _task summary options_. **/
export type CliAgentPackageReportMode = {
	readonly package_count: number;
	readonly recommend_agents: boolean;
};

/** Responsibilities: _CLI lint diagnostics_, _task summary options_. **/
export type CliLintReportRequest = {
	readonly report: LintRunResult;
	readonly options: CliOptions;
	readonly test_target_links: readonly TestTargetLink[];
	readonly agent_package_mode: CliAgentPackageReportMode;
};
