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

describe("complete cache parse diagnostics", () => {
	test("preserves parse diagnostic fields on cold complete-cache execution", async () => {
		const expected_parse_diagnostic = {
			file: "module.ts",
			line: 1,
			message: "typescript parse error: Expression expected.",
			hint: "correct the syntax before applying structural lint rules. Do not: rely on regex recovery for malformed code.",
			rule_id: "parse-error",
			scope_category: "file",
		};
		const scenario = new CompleteCacheCliFixture(
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new PythonImportFileIndex(new NodePathAdapter()),
			new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters()),
		);
		scenario.set_source("export const value = ;\n");
		let cold_diagnostics: ReturnType<CompleteCacheCliFixture["diagnostic_values"]> = [];
		try {
			const cold_execution = new ProjectLintExecution(scenario.execution_options(new LintStageTimer()));
			const cold = cold_execution.run();
			const parse_violations = cold.report.violations.filter(
				(item) => item.rule_id() === expected_parse_diagnostic.rule_id,
			);
			cold_diagnostics = scenario.diagnostic_values(parse_violations);
		} finally {
			await scenario.close();
			process.env[NODE_ENV_VARIABLE] = "test";
		}
		expect(cold_diagnostics).toEqual([expected_parse_diagnostic]);
	});

	test("preserves parse diagnostic fields on warm complete-cache execution", async () => {
		process.env[NODE_ENV_VARIABLE] = "production";
		const scenario = new CompleteCacheCliFixture(
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new PythonImportFileIndex(new NodePathAdapter()),
			new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters()),
		);
		scenario.set_source("export const value = ;\n");
		let warm_diagnostics: ReturnType<CompleteCacheCliFixture["diagnostic_values"]> = [];
		try {
			const cold_execution = new ProjectLintExecution(scenario.execution_options(new LintStageTimer()));
			cold_execution.run();
			const warm_execution = new ProjectLintExecution(scenario.execution_options(new LintStageTimer()));
			const warm = warm_execution.run();
			warm_diagnostics = scenario.diagnostic_values(
				warm.report.violations.filter((item) => item.rule_id() === "parse-error"),
			);
		} finally {
			await scenario.close();
			process.env[NODE_ENV_VARIABLE] = "test";
		}
		expect(warm_diagnostics).toEqual([
			{
				file: "module.ts",
				line: 1,
				message: "typescript parse error: Expression expected.",
				hint: "correct the syntax before applying structural lint rules. Do not: rely on regex recovery for malformed code.",
				rule_id: "parse-error",
				scope_category: "file",
			},
		]);
	});
});
