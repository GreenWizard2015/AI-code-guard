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

import { COMPOSITION_FILES, GROUPED_PROTOCOL_FILES } from "tests/core/constants/architecture/constants";

describe("coding-lint architecture and metrics rules - grouped contracts", () => {
	test("ignores minimum size for the only file in a code category", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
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
				"python_single/request_data.py": [
					"from dataclasses import dataclass",
					"@dataclass",
					"class RequestData:",
					"    value: str",
				].join("\n"),
				"python_single/worker.py": "class Worker:\n    pass",
				"typescript_single/helper.ts": "export function helper(): void {}",
				"typescript_single/worker.ts": "export class Worker {}",
				"fallback_single/imports.py": "import math",
				"fallback_group/imports_one.py": "import math",
				"fallback_group/imports_two.py": "import os",
				"fallback_ts_single/import.ts": 'import { value } from "./value"; export { value };',
				"fallback_ts_group/import_one.ts": 'import { value } from "./value"; export { value };',
				"fallback_ts_group/import_two.ts": 'import { other } from "./other"; export { other };',
				"shared/reader_one.py": [
					"from typing import Protocol",
					"",
					"class ReaderContract(Protocol):",
					"    def content_for(self, key: str) -> str: ...",
				].join("\n"),
				"shared/reader_two.py": [
					"from typing import Protocol",
					"",
					"class WriterContract(Protocol):",
					"    def write(self, value: str) -> None: ...",
				].join("\n"),
				"shared/reader_one.ts": "export interface ReaderContract { read(): string; }",
				"shared/reader_two.ts": "export interface WriterContract { write(value: string): void; }",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const minimum_size_files = new Set(
			violations.filter((item) => item.rule_id() === "file-min-size").map((item) => item.file()),
		);
		expect({
			file_count: minimum_size_files.size,
			fallback_python_import_one: minimum_size_files.has("fallback_group/imports_one.py"),
			fallback_python_import_two: minimum_size_files.has("fallback_group/imports_two.py"),
			fallback_typescript_import_one: minimum_size_files.has("fallback_ts_group/import_one.ts"),
			fallback_typescript_import_two: minimum_size_files.has("fallback_ts_group/import_two.ts"),
			shared_python_reader: minimum_size_files.has("shared/reader_one.py"),
			shared_typescript_reader: minimum_size_files.has("shared/reader_one.ts"),
			shared_python_writer: minimum_size_files.has("shared/reader_two.py"),
			shared_typescript_writer: minimum_size_files.has("shared/reader_two.ts"),
		}).toEqual({
			file_count: 8,
			fallback_python_import_one: true,
			fallback_python_import_two: true,
			fallback_typescript_import_one: true,
			fallback_typescript_import_two: true,
			shared_python_reader: true,
			shared_typescript_reader: true,
			shared_python_writer: true,
			shared_typescript_writer: true,
		});
		expect(
			violations.some((item) => item.file() === "fallback_single/imports.py" && item.rule_id() === "file-min-size"),
		).toBe(false);
	});

	test("ignores minimum size for a single Python protocol file", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());

		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: process.cwd(),
			}),
			GROUPED_PROTOCOL_FILES,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect({
			short: violations.some((item) => item.message() === "file is too short"),
			multiple_classes: violations.some((item) => item.message() === "file contains too many top-level classes"),
		}).toEqual({ short: false, multiple_classes: false });
	});

	test("suggests grouping a lone exception class", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());

		const violations = test_fixture.with_lint_request(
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
				"single-error.ts": "export class SingleError extends Error {}",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.map((item) => ({ message: item.message(), scope_category: item.scope_category() })),
		).toContainEqual({
			message: "exception class should be colocated with its caller",
			scope_category: "folder",
		});
	});

	test("does not suggest exception grouping when the caller is colocated", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());

		const violations = test_fixture.with_lint_request(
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
				"agent-response.ts": [
					"export class AgentValidationError extends Error {}",
					"export function parse_agent_response(): void {}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.map((item) => item.message())).not.toContain(
			"exception class should be colocated with its caller",
		);
	});

	test("allows small dataclass and exception files", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());

		const violations = test_fixture.with_lint_request(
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
				"small-data.py": [
					"from dataclasses import dataclass",
					"",
					"@dataclass",
					"class SmallData:",
					"    value: str",
				].join("\n"),
				"small-error.ts": "export class SmallError extends Error {}",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.filter(
				(violation) =>
					(violation.file() === "small-data.py" || violation.file() === "small-error.ts") &&
					violation.message().includes("file has"),
			),
		).toHaveLength(0);
	});

	test("rejects nested classes in TypeScript and Python", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());

		const violations = test_fixture.with_lint_request(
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
				"nested-class.ts": ["class Outer {", "  static Inner = class Inner {};", "}"].join("\n"),
				"nested-class.py": ["class Outer:", "    class Inner:", "        pass"].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const messages = violations.map((item) => item.message());

		expect(messages).toEqual(expect.arrayContaining(["nested classes are not allowed (1)"]));
		expect(messages.filter((message) => message === "nested classes are not allowed (1)")).toHaveLength(2);
	});

	test("rejects nested classes in functions and object expressions", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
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
				"nested-expressions.ts": [
					"const create = () => class FunctionInner {};",
					"const holder = { inner: class ObjectInner {} };",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const messages = violations.map((item) => item.message());

		expect(messages).toContain("nested classes are not allowed (2)");
	});

	test("allows a class declared directly in a namespace", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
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
				"status_model.ts": ["export namespace StatusModel {", "  export class StatusBoard {}", "}"].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.map((item) => item.rule_id())).not.toContain("nested-class");
	});

	test("reports composition deeper than three classes", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());

		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: process.cwd(),
			}),
			COMPOSITION_FILES,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const messages = violations.map((item) => item.message());

		expect(messages).toContain(
			"class composition is too deep (found 4 levels): CompositionRoot -> CompositionMiddle -> CompositionLeaf -> CompositionEnd",
		);
	});
});
