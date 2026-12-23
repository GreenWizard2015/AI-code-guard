import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("broad catch diagnostics", () => {
	test("reports a catch that binds but does not narrow an arbitrary error", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"task-runner.ts": [
					"export class TaskRunner {",
					"\tpublic run_task(task: () => void): void {",
					"\t\ttry {",
					"\t\t\ttask();",
					"\t\t} catch (error) {",
					"\t\t\tconsole.error(error);",
					"\t\t}",
					"\t}",
					"}",
				].join("\n"),
				"bare-catch.ts": "function run_task(): void { try { perform(); } catch { return; } }",
				"rethrow.ts": [
					"function run_task(task: () => void): void {",
					"\ttry { task(); } catch (error) { throw error; }",
					"}",
				].join("\n"),
				"preserve-cause.ts": [
					"function run_task(task: () => void): void {",
					"\ttry { task(); } catch (error) {",
					'\t\tthrow new Error("Task failed", { cause: error });',
					"\t}",
					"}",
				].join("\n"),
				"cleanup-finally-rethrow.ts": [
					"function publish(): void {",
					"\ttry { stage(); } catch (error) {",
					"\t\ttry { cleanup(); } finally { throw error; }",
					"\t}",
					"}",
				].join("\n"),
				"narrowed.ts": [
					"function run_task(task: () => void): void {",
					"\ttry { task(); } catch (error) {",
					"\t\tif (error instanceof TypeError) { return; } else { throw error; }",
					"\t}",
					"}",
				].join("\n"),
				"partially-narrowed.ts": [
					"function run_task(task: () => void): void {",
					"\ttry { task(); } catch (error) {",
					"\t\tif (error instanceof TypeError) { return; }",
					"\t}",
					"}",
				].join("\n"),
				"unmatched-predicate.ts": [
					"function run_task(task: () => void): void {",
					"\ttry { task(); } catch (error) {",
					"\t\tif (is_expected_boundary_failure(error)) { return; }",
					"\t}",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const broad_catch_files = new Map<string, number>();
		for (const violation of violations.filter((item) => item.rule_id() === "broad-except")) {
			const file = violation.file();
			broad_catch_files.set(file, (broad_catch_files.get(file) ?? 0) + 1);
		}
		const broad_catch_counts = [...broad_catch_files.values()];
		expect({
			bare_catch: broad_catch_files.get("bare-catch.ts"),
			partially_narrowed: broad_catch_files.get("partially-narrowed.ts"),
			unmatched_predicate: broad_catch_files.get("unmatched-predicate.ts"),
			total: broad_catch_counts.reduce((sum, count) => sum + count, 0),
		}).toEqual({ bare_catch: 1, partially_narrowed: 1, unmatched_predicate: 1, total: 3 });
	});

	test("accepts an explicit return for a handled error and rethrows every other value", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"handled-errors.ts": [
					"function run_task(task: () => void): void {",
					"\ttry {",
					"\t\ttask();",
					"\t} catch (error) {",
					"\t\tif (error instanceof TypeError) {",
					"\t\t\treturn;",
					"\t\t}",
					"\t\tthrow error;",
					"\t}",
					"}",
				].join("\n"),
				"boundary-predicate.ts": [
					"function run_task(task: () => void): void {",
					"\ttry { task(); } catch (error) {",
					"\t\tif (!is_expected_boundary_failure(String(error))) { throw error; }",
					"\t\treturn;",
					"\t}",
					"}",
				].join("\n"),
				"classified-boundary-message-alias.ts": [
					"function remove_temporary_file(): void {",
					"\ttry { remove_file(); } catch (error) {",
					"\t\tconst message = String(error);",
					"\t\tif (!is_system_failure(message)) { throw error; }",
					'\t\tif (!message.includes("ENOENT")) { throw error; }',
					"\t}",
					"}",
				].join("\n"),
				"transaction-rollback.ts": [
					"function publish(): void {",
					"\ttry { stage(); commit(); } catch (error) {",
					"\t\tsnapshot.restore_failure(String(error));",
					"\t}",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "broad-except")).toHaveLength(0);
	});

	test("accepts a catch limited to JSON parsing and rejects wider work", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"json-boundary.ts": [
					"function decode(text: string): { stdout: string; exit_code: number } {",
					"\ttry { return JSON.parse(text); }",
					'\tcatch { return { stdout: "invalid JSON", exit_code: 1 }; }',
					"}",
				].join("\n"),
				"wider-boundary.ts": [
					"function decode(text: string): { stdout: string; exit_code: number } {",
					"\ttry { const value = JSON.parse(text); validate(value); return value; }",
					'\tcatch { return { stdout: "invalid", exit_code: 1 }; }',
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "broad-except").map((item) => item.file())).toEqual([
			"wider-boundary.ts",
		]);
	});

	test("accepts error conversion around one imported VM execution call", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"vm-boundary.ts": [
					'import { runInContext } from "node:vm";',
					"function execute(context: object): { done: boolean; error: string } {",
					'\ttry { runInContext("void 0", context); }',
					"\tcatch (error) { return { done: true, error: String(error) }; }",
					'\treturn { done: true, error: "" };',
					"}",
				].join("\n"),
				"expanded-vm-boundary.ts": [
					'import { runInContext } from "node:vm";',
					"function execute(context: object): { done: boolean; error: string } {",
					'\ttry { runInContext("void 0", context); cleanup(); }',
					"\tcatch (error) { return { done: true, error: String(error) }; }",
					'\treturn { done: true, error: "" };',
					"}",
				].join("\n"),
				"assigned-vm-result.ts": [
					'import { runInContext } from "node:vm";',
					"function execute(context: object): string {",
					"\tlet result: unknown;",
					'\ttry { result = runInContext("42", context); }',
					"\tcatch (error) { return String(error); }",
					"\treturn String(result);",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "broad-except")).toHaveLength(0);
	});
});
