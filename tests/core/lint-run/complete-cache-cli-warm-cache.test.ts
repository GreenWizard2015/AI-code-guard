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

describe("complete cache warm stage behavior", () => {
	test("reads the complete cache on a warm execution", async () => {
		process.env[NODE_ENV_VARIABLE] = "production";
		const scenario = new CompleteCacheCliFixture(
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new PythonImportFileIndex(new NodePathAdapter()),
			new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters()),
		);
		const warm_timer = new LintStageTimer();
		let warm_stages: string[] = [];
		try {
			const cold_execution = new ProjectLintExecution(scenario.execution_options(new LintStageTimer()));
			cold_execution.run();
			const warm_execution = new ProjectLintExecution(scenario.execution_options(warm_timer));
			warm_execution.run();
			warm_stages = warm_timer.durations().map((stage) => stage.name);
		} finally {
			await scenario.close();
			process.env[NODE_ENV_VARIABLE] = "test";
		}
		expect(warm_stages).toContain("startup.complete-cache-read");
	});

	test("allows a small source edit when the file analysis cache stays above the limit", async () => {
		process.env[NODE_ENV_VARIABLE] = "production";
		const scenario = new CompleteCacheCliFixture(
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new PythonImportFileIndex(new NodePathAdapter()),
			new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters()),
		);
		const timer = new LintStageTimer();
		let failure_message = "";
		let file_cache_counts = { hits: 0, misses: 0 };
		let cache_record_exists = false;
		try {
			const result = scenario.small_edit_cache_limit_result(timer);
			failure_message = result.failure_message;
			file_cache_counts = result.file_cache_counts;
			cache_record_exists = result.cache_record_exists;
		} finally {
			await scenario.close();
			process.env[NODE_ENV_VARIABLE] = "test";
		}
		expect({ failure_message, file_cache_counts, cache_record_exists }).toEqual({
			failure_message: "",
			file_cache_counts: { hits: 10, misses: 1 },
			cache_record_exists: true,
		});
	});

	test("skips warm analysis after reading a complete cache", async () => {
		process.env[NODE_ENV_VARIABLE] = "production";
		const scenario = new CompleteCacheCliFixture(
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new PythonImportFileIndex(new NodePathAdapter()),
			new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters()),
		);
		const warm_timer = new LintStageTimer();
		let warm_stages: string[] = [];
		try {
			const cold_execution = new ProjectLintExecution(scenario.execution_options(new LintStageTimer()));
			cold_execution.run();
			const warm_execution = new ProjectLintExecution(scenario.execution_options(warm_timer));
			warm_execution.run();
			warm_stages = warm_timer.durations().map((stage) => stage.name);
		} finally {
			await scenario.close();
			process.env[NODE_ENV_VARIABLE] = "test";
		}
		expect(warm_stages).not.toContain("startup");
	});

	test("records a complete-cache hit on a warm execution", async () => {
		process.env[NODE_ENV_VARIABLE] = "production";
		const scenario = new CompleteCacheCliFixture(
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new PythonImportFileIndex(new NodePathAdapter()),
			new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters()),
		);
		const warm_timer = new LintStageTimer();
		let cache_hit = false;
		try {
			const cold_execution = new ProjectLintExecution(scenario.execution_options(new LintStageTimer()));
			cold_execution.run();
			const warm_execution = new ProjectLintExecution(scenario.execution_options(warm_timer));
			warm_execution.run();
			cache_hit = warm_timer
				.cache_statistics()
				.some((statistic) => statistic.cache_name === "Complete lint result" && statistic.hits === 1);
		} finally {
			await scenario.close();
			process.env[NODE_ENV_VARIABLE] = "test";
		}
		expect(cache_hit).toBe(true);
	});

	test("recomputes after same-size source content changes with stable metadata", async () => {
		process.env[NODE_ENV_VARIABLE] = "production";
		const scenario = new CompleteCacheCliFixture(
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new PythonImportFileIndex(new NodePathAdapter()),
			new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters()),
		);
		const timer = new LintStageTimer();
		let metadata_unchanged = false;
		let recomputed = false;
		let has_parse_error = false;
		try {
			const edit = scenario.edit_source_after_cold_cache(timer);
			metadata_unchanged = edit.metadata_unchanged;
			has_parse_error = edit.has_parse_error;
			recomputed = edit.recomputed;
		} finally {
			await scenario.close();
			process.env[NODE_ENV_VARIABLE] = "test";
		}
		expect({ metadata_unchanged, recomputed, has_parse_error }).toEqual({
			metadata_unchanged: true,
			recomputed: true,
			has_parse_error: true,
		});
	});

	test("reuses the refreshed result after the metadata-preserving edit", async () => {
		process.env[NODE_ENV_VARIABLE] = "production";
		const scenario = new CompleteCacheCliFixture(
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new PythonImportFileIndex(new NodePathAdapter()),
			new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters()),
		);
		const timer = new LintStageTimer();
		let has_parse_error = false;
		try {
			scenario.edit_source_after_cold_cache(new LintStageTimer());
			const warm_execution = new ProjectLintExecution(scenario.execution_options(timer));
			const warm = warm_execution.run();
			has_parse_error = warm.report.violations.some((item) => item.rule_id() === "parse-error");
		} finally {
			await scenario.close();
			process.env[NODE_ENV_VARIABLE] = "test";
		}
		const stages = timer.durations().map((stage) => stage.name);
		expect({
			cache_read: stages.includes("startup.complete-cache-read"),
			analysis_skipped: !stages.includes("startup"),
			has_parse_error,
		}).toEqual({
			cache_read: true,
			analysis_skipped: true,
			has_parse_error: true,
		});
	});
});
