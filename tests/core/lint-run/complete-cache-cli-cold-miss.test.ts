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
import { CompleteCacheCliColdMissScenario } from "tests/core/lint-run/complete-cache-cli-cold-miss-scenario";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";

describe("complete cache miss reporting", () => {
	test("records a cache miss on a cold execution", async () => {
		process.env[NODE_ENV_VARIABLE] = "production";
		const fixture = new CompleteCacheCliFixture(
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new PythonImportFileIndex(new NodePathAdapter()),
			new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters()),
		);
		const timer = new LintStageTimer();
		const execution = new ProjectLintExecution(fixture.execution_options(timer));
		try {
			execution.run();
		} finally {
			await fixture.close();
			process.env[NODE_ENV_VARIABLE] = "test";
		}
		expect(
			timer
				.cache_statistics()
				.some((statistic) => statistic.cache_name === "Complete lint result" && statistic.misses === 1),
		).toBe(true);
	});

	test("fails above the cache miss limit before publishing a cache record", async () => {
		const timer = new LintStageTimer();
		const scenario = new CompleteCacheCliColdMissScenario();
		const result = await scenario.cold_miss_limit_result();
		expect(timer.cache_statistics()).toEqual([]);
		expect(result).toEqual({
			failure_message: "Error: Cache miss usage 100% exceeds the configured maximum of 10%; cache was not written.",
			cache_record_exists: false,
			file_cache_record_count: 0,
		});
	});

	test("preserves cached results when source edits exceed the miss limit", async () => {
		const timer = new LintStageTimer();
		const scenario = new CompleteCacheCliColdMissScenario();
		const result = await scenario.edited_source_miss_limit_result();
		expect(timer.cache_statistics()).toEqual([]);
		expect({ failure_message: result.failure_message, final_cache_state: result.final_cache_state }).toEqual({
			failure_message: "Error: Cache miss usage 19% exceeds the configured maximum of 10%; cache was not written.",
			final_cache_state: result.initial_cache_state,
		});
	});

	test("preserves file cache records when a new directory entry exceeds the miss limit", async () => {
		const timer = new LintStageTimer();
		const scenario = new CompleteCacheCliColdMissScenario();
		const result = await scenario.added_source_miss_limit_result(timer);

		expect({
			cache_statistics: timer.cache_statistics(),
			failure_message: result.failure_message,
			final_cache_state: result.final_cache_state,
		}).toEqual({
			cache_statistics: [
				{ cache_name: "Complete lint result", hits: 0, misses: 1, miss_files: [] },
			],
			failure_message: "Error: Cache miss usage 100% exceeds the configured maximum of 10%; cache was not written.",
			final_cache_state: result.initial_cache_state,
		});
	});
});
