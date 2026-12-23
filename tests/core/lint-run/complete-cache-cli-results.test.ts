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

describe("complete cache result parity", () => {
	test("preserves exact file results between cold and warm executions", async () => {
		process.env[NODE_ENV_VARIABLE] = "production";
		const scenario = new CompleteCacheCliFixture(
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new PythonImportFileIndex(new NodePathAdapter()),
			new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters()),
		);
		const cold_timer = new LintStageTimer();
		const warm_timer = new LintStageTimer();
		let files_match = false;
		try {
			const cold_execution = new ProjectLintExecution(scenario.execution_options(cold_timer));
			const cold = cold_execution.run();
			const warm_execution = new ProjectLintExecution(scenario.execution_options(warm_timer));
			const warm = warm_execution.run();
			files_match = JSON.stringify(cold.report.files) === JSON.stringify(warm.report.files);
		} finally {
			await scenario.close();
			process.env[NODE_ENV_VARIABLE] = "test";
		}
		expect(files_match).toBe(true);
	});

	test("preserves diagnostic results between cold and warm executions", async () => {
		process.env[NODE_ENV_VARIABLE] = "production";
		const scenario = new CompleteCacheCliFixture(
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new PythonImportFileIndex(new NodePathAdapter()),
			new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters()),
		);
		const cold_timer = new LintStageTimer();
		const warm_timer = new LintStageTimer();
		let diagnostics_match = false;
		try {
			const cold_execution = new ProjectLintExecution(scenario.execution_options(cold_timer));
			const cold = cold_execution.run();
			const warm_execution = new ProjectLintExecution(scenario.execution_options(warm_timer));
			const warm = warm_execution.run();
			diagnostics_match =
				scenario.diagnostic_signatures(cold.report.violations) ===
				scenario.diagnostic_signatures(warm.report.violations);
		} finally {
			await scenario.close();
			process.env[NODE_ENV_VARIABLE] = "test";
		}
		expect(diagnostics_match).toBe(true);
	});
});
