import type { Buffer as NodeBuffer } from "node:buffer";
import type { SpawnSyncOptions, SpawnSyncReturns } from "node:child_process";
import type process_api from "node:process";
import type { Writable } from "node:stream";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeOperatingSystemAdapterProtocol } from "src/node_adapter_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { ReviewAgentSelection } from "src/task_review_types";

export type CommandResult = { status: number; error_message: string };
export type CommandSpawnResult = SpawnSyncReturns<NodeBuffer>;
export type CallableCommandSpawn = (
	command: string,
	args: readonly string[],
	options: SpawnSyncOptions,
) => CommandSpawnResult;

/** Responsibilities: _command execution_. **/
export interface CommandRunnerContract {
	run(command: string, args: readonly string[], env: typeof process_api.env, cwd: string): CommandResult;
}

export type TestRunnerRequest = {
	readonly args: readonly string[];
	readonly help_requested: boolean;
	readonly headless: boolean;
	readonly skip_quality: boolean;
	readonly skip_tests: boolean;
	readonly force_review: boolean;
	readonly review_agent: ReviewAgentSelection;
};

export type TestExecutionRequest = {
	readonly jest_arguments: readonly string[];
	readonly environment: typeof process_api.env;
	readonly dependencies_ready: boolean;
};

export type QualityCheck = {
	readonly label: string;
	readonly command: string;
	readonly args: readonly string[];
	readonly environment: typeof process_api.env;
	readonly supports_review_options: boolean;
	readonly supports_review_agent: boolean;
};

export type PythonUnusedChecks = {
	readonly imports: QualityCheck;
	readonly declarations: QualityCheck;
};

export type QualityCheckRunOptions = {
	readonly force_review: boolean;
	readonly review_agent: ReviewAgentSelection;
};

export type QualityCheckProcessOptions = {
	readonly project_root: string;
	readonly command_runner: CommandRunnerContract;
	readonly output: TestRunnerOutput;
	readonly source_text: ProjectSourceIOContract;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly operating_system: NodeOperatingSystemAdapterProtocol;
};

export type QualityStageRequest = {
	readonly skip_quality: boolean;
	readonly skip_tests: boolean;
	readonly quality_options: QualityCheckRunOptions;
};

/** Responsibilities: _prepared quality and test stages_. **/
export type PreparedTestExecution = {
	readonly quality: QualityStageRequest;
	readonly tests: TestExecutionRequest;
};

export type QualityCheckArgument = {
	readonly enabled: boolean;
	readonly argument: string;
};

export type ProjectPythonSourceFilePaths = readonly string[];
/** Responsibilities: _process exit signaling_. **/
export interface ProcessExitContract {
	exit(status: number): void;
}

/** Responsibilities: _test-runner standard output_, _test-runner error output_. **/
export type TestRunnerOutput = {
	readonly stdout: Writable;
	readonly stderr: Writable;
};
