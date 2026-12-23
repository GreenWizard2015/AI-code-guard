#!/usr/bin/env node

import { CliEntryInvocation } from "src/core/cli_entry_invocation";
import { IS_CLI_ENTRY, PROCESS_EXIT_TERMINATION_KIND } from "src/core/constants";
import { LintStageTimer } from "src/lint_stage_timer";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodePlatformAdapter } from "src/node_platform_adapter";
import type { LintStageTimerContract } from "src/shared_services_protocols";

/** Responsibilities: _CLI entry invocation_. **/
export async function run_cli_entry(): Promise<void> {
	const stage_timer: LintStageTimerContract = new LintStageTimer();
	const invocation = new CliEntryInvocation(process.argv, new NodePathAdapter(), new NodePlatformAdapter());
	const options = invocation.options(stage_timer);
	const cli = invocation.application();
	const status = await cli.run_project(options, stage_timer);
	if (status.termination.kind === PROCESS_EXIT_TERMINATION_KIND) {
		process.exit(status.termination.code);
	}
	if (status.lint_failed || status.review_failed) {
		process.exit(1);
	}
}

if (IS_CLI_ENTRY) {
	await run_cli_entry();
}
