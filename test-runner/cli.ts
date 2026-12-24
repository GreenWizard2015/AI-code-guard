#!/usr/bin/env node
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";

import { spawnSync } from "node:child_process";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodePlatformAdapter } from "src/node_platform_adapter";
import { CommandExecution } from "test-runner/command_execution";
import { TestExecution } from "test-runner/test_execution";

{
	const node_process_adapter = new NodeRuntimeAdapter();
	const PATH_ADAPTER = new NodePathAdapter();
	const PLATFORM_ADAPTER = new NodePlatformAdapter();
	const ROOT = PATH_ADAPTER.resolve(PATH_ADAPTER.dirname(PLATFORM_ADAPTER.file_path(import.meta.url)), "..");
	const COMMAND_RUNNER = new CommandExecution(spawnSync);
	const TEST_RUNNER = new TestExecution({
		project_root: ROOT,
		command_runner: COMMAND_RUNNER,
		output: { stdout: node_process_adapter.stdout_stream(), stderr: node_process_adapter.stderr_stream() },
		source_text: new SourceText(),
		path_adapter: PATH_ADAPTER,
		operating_system: PLATFORM_ADAPTER,
	});
	const ARGUMENT_SEPARATOR = "--";
	const PROCESS_ARGUMENTS = node_process_adapter.arguments().slice(2);
	const PROVIDED_ARGS = PROCESS_ARGUMENTS.filter((argument) => argument !== ARGUMENT_SEPARATOR);
	const STATUS = TEST_RUNNER.run_args(PROVIDED_ARGS);
	if (STATUS !== 0) {
		node_process_adapter.terminate(STATUS);
	}
}
