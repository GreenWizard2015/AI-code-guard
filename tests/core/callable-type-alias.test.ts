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
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("callable type aliases", () => {
	test("requires inline function types to use Callable-prefixed aliases in both languages", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture
			.with_lint_request(
				new LintRunConfiguration({
					source_io: new SourceText(),
					file_io: new NodeFileIO(process.cwd()),
					ts_source_cache: new TypeScriptSourceFileCache(),
					python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
					worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
					project_context_adapters: project_context_adapters_1,
					reporting_root: process.cwd(),
				}),
				{
					"callbacks.ts": [
						"type Handler = (value: string) => void;",
						"type CallableHandler = (value: string) => void;",
						"type Service = { handler: (value: string) => void };",
						"type CallableServiceHandler = (value: string) => void;",
						"type ServiceContract = { handler: CallableServiceHandler };",
						"",
						"export {};",
					].join("\n"),
					"callbacks.py": [
						"from typing import Callable, TypeAlias",
						"Handler: TypeAlias = Callable[[str], None]",
						"CallableHandler: TypeAlias = Callable[[str], None]",
						"",
						"def subscribe(callback: Callable[[str], None]) -> None:",
						"    return None",
						"",
						"def subscribe_named(callback: CallableHandler) -> None:",
						"    return None",
					].join("\n"),
				},
				(production_lint_configuration, options, mode) =>
					production_lint_configuration.lint_report(options, mode).report.violations,
			)
			.filter((violation) => violation.rule_id() === "callable-type-alias");

		const locations = violations
			.map((violation) => [violation.file(), violation.line()] as const)
			.sort(
				([left_file, left_line], [right_file, right_line]) =>
					left_file.localeCompare(right_file) || left_line - right_line,
			);
		expect({
			count: locations.length,
			first_python: locations[0],
			second_python: locations[1],
			first_typescript: locations[2],
			second_typescript: locations[3],
		}).toEqual({
			count: 4,
			first_python: ["callbacks.py", 2],
			second_python: ["callbacks.py", 5],
			first_typescript: ["callbacks.ts", 1],
			second_typescript: ["callbacks.ts", 3],
		});
	});

	test("accepts callable contracts referenced through Callable-prefixed aliases", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture
			.with_lint_request(
				new LintRunConfiguration({
					source_io: new SourceText(),
					file_io: new NodeFileIO(process.cwd()),
					ts_source_cache: new TypeScriptSourceFileCache(),
					python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
					worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
					project_context_adapters: project_context_adapters_1,
					reporting_root: process.cwd(),
				}),
				{
					"callbacks.ts": [
						"type CallableHandler = (value: string) => void;",
						"type HandlerContract = { register(callback: CallableHandler): void };",
					].join("\n"),
					"callbacks.py": [
						"from typing import Callable, TypeAlias",
						"CallableHandler: TypeAlias = Callable[[str], None]",
						"def subscribe(callback: CallableHandler) -> None:",
						"    return None",
					].join("\n"),
				},
				(production_lint_configuration, options, mode) =>
					production_lint_configuration.lint_report(options, mode).report.violations,
			)
			.filter((violation) => violation.rule_id() === "callable-type-alias");

		expect(violations).toEqual([]);
	});
});
