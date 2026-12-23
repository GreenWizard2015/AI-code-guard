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

import { CALLABLE_LIMIT_FILES, SHORT_CLASS_FILES } from "tests/core/constants/architecture/constants";

describe("coding-lint architecture and metrics rules", () => {
	test("counts code after a single-line block comment", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());

		const source_lines = [
			"/** A module comment. */",
			...Array.from({ length: 30 }, (_, index) => `export const value${index} = ${index};`),
		];
		const source = source_lines.join("\n");
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{ "commented.ts": source },
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations).not.toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					file: "commented.ts",
					message: "file is too short",
				}),
			]),
		);
	});

	test("applies the raw maximum file size to test files", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());

		const source = Array.from({ length: 501 }, (_, index) => `const value${index} = ${index};`).join("\n");
		const violations = test_fixture.with_lint_request(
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
				"tests/large.test.ts": source,
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.map((item) => ({
				message: item.message(),
				rule_id: item.rule_id(),
				scope_category: item.scope_category(),
			})),
		).toContainEqual({
			message: "file is too large (found 501 raw lines)",
			rule_id: "file-max-size",
			scope_category: "folder",
		});
	});

	test("reports file, class, method, function, and argument limits", () => {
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
				reporting_root: PROJECT_ROOT,
			}),
			CALLABLE_LIMIT_FILES,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const messages = violations.map((item) => item.message());

		expect({
			file_too_short: messages.includes("file is too short"),
			class_too_short: messages.includes("class is too short"),
			method_too_short: messages.includes("method is too short"),
			function_has_too_many_arguments: messages.includes("function has too many arguments (found 6)"),
			agent_prefix_group: messages.includes('functions share class-like prefix "_Agent_" (2 functions)'),
			worker_prefix_group: messages.includes('functions share class-like prefix "_Worker_" (2 functions)'),
			dispatcher_prefix_group: messages.includes('functions share class-like prefix "_Dispatcher_" (2 functions)'),
		}).toEqual({
			file_too_short: true,
			class_too_short: true,
			method_too_short: true,
			function_has_too_many_arguments: true,
			agent_prefix_group: true,
			worker_prefix_group: true,
			dispatcher_prefix_group: true,
		});
	});

	test("does not apply callable size limits to test files", () => {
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
				reporting_root: PROJECT_ROOT,
			}),
			{
				"tests/short.test.ts": "export function short_test_helper() { return 1; }",
				"tests/short_test.py": "def short_test_helper():\n    return 1",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const messages = violations.map((item) => item.message());

		expect(messages.some((message) => message.includes("function has"))).toBe(false);
		expect(messages.some((message) => message.includes("method has"))).toBe(false);
	});

	test("allows short functions that only raise or throw", () => {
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
				reporting_root: PROJECT_ROOT,
			}),
			{
				"errors.ts":
					'function fail(): never { throw new Error("this is a deliberately long failure message that exceeds the normal callable character allowance for the test and remains descriptive"); }',
				"errors.py":
					'def fail():\n    raise RuntimeError("this is a deliberately long failure message that exceeds the normal callable character allowance for the test and remains descriptive")',
				"ordinary.ts":
					'function value(): string { return "this is a deliberately long return value that exceeds the normal callable character allowance for the test and remains descriptive"; }',
				"ordinary.py":
					'def value():\n    return "this is a deliberately long return value that exceeds the normal callable character allowance for the test and remains descriptive"',
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const short_function_messages = violations
			.filter((item) => item.rule_id() === "callable-min-size")
			.map((item) => item.message());
		expect(short_function_messages).toHaveLength(2);
		expect(short_function_messages).toEqual(["function is too short", "function is too short"]);
	});

	test("applies per-test method limits but no aggregate class-method limit to Python tests", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const source_lines = [
			"import unittest",
			"class TestService(unittest.TestCase):",
			"    def test_large(self):",
			...Array.from({ length: 20 }, (_, index) => `        value_${index} = ${index}`),
			...Array.from({ length: 20 }, (_, index) => `    def test_case_${index}(self):\n        return ${index}`),
			"    def test_case_last(self):",
			"        return 21",
		];
		const source = source_lines.join("\n");
		const violations = test_fixture.with_lint_request(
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
				"tests/test_limits_test.py": source,
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const messages = violations.map((item) => item.message());

		expect(violations.some((item) => item.rule_id() === "test-max-size")).toBe(true);
		expect(messages).not.toContain("class has too many methods (found 22)");
	});

	test("does not cap TypeScript protocol and adapter implementation methods", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const method_names = Array.from({ length: 22 }, (_, index) => `operation_${index}`);
		const signatures = method_names.map((name) => `\t${name}(): void;`).join("\n");
		const methods = method_names.map((name) => `\tpublic ${name}(): void {}`).join("\n");
		const private_methods = method_names.map((name) => `\tprivate ${name}(): void {}`).join("\n");
		const violations = test_fixture.with_lint_request(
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
				"adapter.ts": [
					`interface SourceAdapterProtocol {\n${signatures}\n}`,
					`class SourceAdapter implements SourceAdapterProtocol {\n${methods}\n}`,
				].join("\n"),
				"ordinary.ts": [
					`class OrdinaryService {\n${methods}\n}`,
					`class OrdinaryPrivateService {\n${private_methods}\n}`,
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const limited_classes = violations
			.filter((item) => item.rule_id() === "class-method-max-count")
			.map((item) => item.file())
			.sort();
		expect(limited_classes).toEqual(["ordinary.ts", "ordinary.ts"]);
	});

	test("does not cap Python protocol and adapter implementation methods", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const method_names = Array.from({ length: 22 }, (_, index) => `operation_${index}`);
		const signatures = method_names.map((name) => `    def ${name}(self) -> None: ...`).join("\n");
		const methods = method_names.map((name) => `    def ${name}(self) -> None:\n        return`).join("\n");
		const private_methods = method_names.map((name) => `    def _${name}(self) -> None:\n        return`).join("\n");
		const violations = test_fixture.with_lint_request(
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
				"adapter.py": [
					"from typing import Protocol",
					"class SourceAdapterProtocol(Protocol):",
					signatures,
					"class SourceAdapter(SourceAdapterProtocol):",
					methods,
				].join("\n"),
				"ordinary.py": ["class OrdinaryService:", methods, "class OrdinaryPrivateService:", private_methods].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const limited_classes = violations
			.filter((item) => item.rule_id() === "class-method-max-count")
			.map((item) => item.file())
			.sort();
		expect(limited_classes).toEqual(["ordinary.py", "ordinary.py"]);
	});

	test("allows multiple exception classes in one file", () => {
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
				reporting_root: PROJECT_ROOT,
			}),
			{
				"errors.ts": ["export class FirstError extends Error {}", "export class SecondError extends Error {}"].join(
					"\n",
				),
				"errors.py": ["class FirstError(Exception):", "    pass", "class SecondError(ValueError):", "    pass"].join(
					"\n",
				),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations).not.toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					message: "file contains too many top-level classes",
				}),
			]),
		);
	});

	test("groups class-like prefixes in nested TypeScript functions", () => {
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
				reporting_root: PROJECT_ROOT,
			}),
			{
				"nested-prefix.ts": [
					"function candidate(): void {",
					'  function _Widget_create(): string { return ""; }',
					'  function _Widget_reset(): string { return ""; }',
					"  _Widget_create();",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "class-like-prefix")).toHaveLength(1);
	});

	test("allows short classes when a short file contains multiple classes", () => {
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
				reporting_root: PROJECT_ROOT,
			}),
			SHORT_CLASS_FILES,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.some(
				(violation) =>
					(violation.file() === "small-classes.ts" || violation.file() === "small-classes.py") &&
					violation.message().includes("(min 15)"),
			),
		).toBe(false);
	});
});
