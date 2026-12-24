#!/usr/bin/env node

import { spawn, spawnSync } from "node:child_process";
import { CliEntryInvocation } from "src/core/cli_entry_invocation";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { NodePythonAstProcessLauncher } from "src/core/python-ast/node_python_ast_process_launcher";
import { LintStageTimer } from "src/lint_stage_timer";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodePlatformAdapter } from "src/node_platform_adapter";
import type { LintStageTimerContract } from "src/shared_services_protocols";

/** Responsibilities: _CLI entry invocation_. **/
export async function run_cli_entry(): Promise<void> {
	const stage_timer: LintStageTimerContract = new LintStageTimer();
	const process_adapter = new NodeRuntimeAdapter();
	const process_arguments = process_adapter.arguments();
	const path_adapter = new NodePathAdapter();
	const invocation = new CliEntryInvocation(
		process_arguments,
		path_adapter,
		new NodePlatformAdapter(),
		process_adapter,
		new NodePythonAstProcessLauncher(spawn, spawnSync),
	);
	await invocation.run(stage_timer);
}
await run_cli_entry();
