import { describe, expect, test } from "@jest/globals";
import { NODE_ENV_VARIABLE } from "src/core/constants";
import { ProjectLintExecution } from "src/core/lint-run/project_lint_execution";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { LintStageTimer } from "src/lint_stage_timer";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { CompleteCacheCliFixture } from "tests/bridge/ts/core/complete-cache-cli-fixture";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";

describe("complete cache agent reports", () => {
	test("reuses complete analysis for agent reports", async () => {
		process.env[NODE_ENV_VARIABLE] = "production";
		const scenario = new CompleteCacheCliFixture(
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new PythonImportFileIndex(new NodePathAdapter()),
			new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters()),
		);
		const agent_timer = new LintStageTimer();
		let links_match = false;
		try {
			const cold_execution = new ProjectLintExecution(scenario.execution_options(new LintStageTimer()));
			const cold = cold_execution.run();
			const agent_execution = new ProjectLintExecution(scenario.execution_options(agent_timer, true));
			const agent = agent_execution.run();
			links_match = JSON.stringify(agent.test_target_links) === JSON.stringify(cold.test_target_links);
		} finally {
			await scenario.close();
			process.env[NODE_ENV_VARIABLE] = "test";
		}
		expect(links_match).toBe(true);
	});

	test("reads complete analysis cache for agent reports", async () => {
		process.env[NODE_ENV_VARIABLE] = "production";
		const scenario = new CompleteCacheCliFixture(
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new PythonImportFileIndex(new NodePathAdapter()),
			new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters()),
		);
		const agent_timer = new LintStageTimer();
		let cache_hit = false;
		try {
			const cold_execution = new ProjectLintExecution(scenario.execution_options(new LintStageTimer()));
			cold_execution.run();
			const agent_execution = new ProjectLintExecution(scenario.execution_options(agent_timer, true));
			agent_execution.run();
			const warm_stages = agent_timer.durations().map((stage) => stage.name);
			cache_hit = warm_stages.includes("startup.complete-cache-read") && !warm_stages.includes("startup");
		} finally {
			await scenario.close();
			process.env[NODE_ENV_VARIABLE] = "test";
		}
		expect(cache_hit).toBe(true);
	});
});
