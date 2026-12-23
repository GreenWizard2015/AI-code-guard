import { describe, expect, test } from "@jest/globals";
import { ProjectLintExecution } from "src/core/lint-run/project_lint_execution";
import { ProjectSourceFilterCheck } from "src/core/lint-run/project_source_filter_check";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { LintStageTimer } from "src/lint_stage_timer";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { CompleteCacheCliFixture } from "tests/bridge/ts/core/complete-cache-cli-fixture";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";

describe("source filter diagnostic check", () => {
	test("reports diagnostics present only without source filters", () => {
		const rule = new DiagnosticRule("dynamic-import");
		const violation = rule.violation("src/example.ts", 4);
		const check = new ProjectSourceFilterCheck(true, [], [violation], ["src/example.ts"], new NodePathAdapter());
		const value = check.value();
		const difference_summaries: string[] = [];
		for (const difference of value.differences) {
			difference_summaries.push(`${difference.kind}:${difference.violation.rule_id()}`);
		}
		expect({
			kind: value.kind,
			files_checked: value.files_checked,
			difference_summaries,
		}).toEqual({ kind: "completed", files_checked: 1, difference_summaries: ["unfiltered-only:dynamic-import"] });
	});

	test("completes with no differences for mixed source files", () => {
		const check = new ProjectSourceFilterCheck(
			true,
			[],
			[],
			["src/example.py", "src/file.tsx", "src/file.mts"],
			new NodePathAdapter(),
		);
		const value = check.value();
		expect({
			kind: value.kind,
			difference_count: value.differences.length,
			files_checked: value.files_checked,
		}).toEqual({
			kind: "completed",
			difference_count: 0,
			files_checked: 2,
		});
	});

	test("skips disabled source filter checks", () => {
		const rule = new DiagnosticRule("dynamic-import");
		const violation = rule.violation("src/example.ts", 4);
		const check = new ProjectSourceFilterCheck(false, [], [violation], ["src/example.ts"], new NodePathAdapter());
		const value = check.value();
		expect({
			kind: value.kind,
			difference_count: value.differences.length,
			files_checked: value.files_checked,
		}).toEqual({
			kind: "skipped",
			difference_count: 0,
			files_checked: 0,
		});
	});

	test("counts no TypeScript files when only Python files are present", () => {
		const check = new ProjectSourceFilterCheck(true, [], [], ["src/example.py"], new NodePathAdapter());
		const value = check.value();
		expect(value.files_checked).toBe(0);
	});

	test("completes source filter comparison during project execution", async () => {
		const scenario = new CompleteCacheCliFixture(
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new PythonImportFileIndex(new NodePathAdapter()),
			new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters()),
		);
		let check_completed = false;
		try {
			const options = scenario.execution_options(new LintStageTimer());
			const execution = new ProjectLintExecution({
				...options,
				options: { ...options.options, source_filter: { check_source_filters: true } },
			});
			const result = execution.run();
			check_completed = result.source_filter_check.value().kind === "completed";
		} finally {
			await scenario.close();
		}
		expect(check_completed).toBe(true);
	});

	test("counts TypeScript files during project source filter execution", async () => {
		const scenario = new CompleteCacheCliFixture(
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new PythonImportFileIndex(new NodePathAdapter()),
			new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters()),
		);
		let files_checked = 0;
		try {
			const options = scenario.execution_options(new LintStageTimer());
			const execution = new ProjectLintExecution({
				...options,
				options: { ...options.options, source_filter: { check_source_filters: true } },
			});
			const result = execution.run();
			files_checked = result.source_filter_check.value().files_checked;
		} finally {
			await scenario.close();
		}
		expect(files_checked).toBe(1);
	});
});
