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
import { PYTHON_COMPOSITION_FILES } from "tests/core/constants/ast_analysis/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("coding-lint shared metrics - grouped type boundaries", () => {
	test("rejects generic class field types", () => {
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
				reporting_root: process.cwd(),
			}),
			{
				"generic-fields.ts": [
					"class GenericFields {",
					"  any_value: any;",
					"  object_value: object;",
					"  unknown_value: unknown;",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const generic_fields = violations.filter(
			(item) => item.message().includes("field") && item.message().includes("instead"),
		);
		expect({
			count: generic_fields.length,
			all_file_scope: generic_fields.every((item) => item.scope_category() === "file"),
			all_type_warnings: generic_fields.every((item) => item.rule_id() === "type-warning"),
		}).toEqual({ count: 3, all_file_scope: true, all_type_warnings: true });
	});

	test("does not ignore project-owned boundary types", () => {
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
				reporting_root: process.cwd(),
			}),
			{
				"reviewed-boundaries.ts": [
					"function first(request: DispatchRequest) { return request.method + request.path; }",
					"function second(request: DispatchRequest) { return request.method + request.path; }",
					"function third(request: DispatchRequest) { return request.method + request.path; }",
					"function fourth(request: DispatchRequest) { return request.method + request.path; }",
					"function render(message: FacebookMessage) { return message.name + message.text; }",
					"function serialize(message: FacebookMessage) { return message.name + message.text; }",
					"function display(message: FacebookMessage) { return message.name + message.text; }",
					"function format(message: FacebookMessage) { return message.name + message.text; }",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(violations.some((item) => item.message().includes("share parameter set"))).toBe(true);
	});

	test("hints at a wrapper and checking all usages for shared platform types", () => {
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
				reporting_root: process.cwd(),
			}),
			{
				"platform-wrapper.ts": [
					"type TextAreaElement = { value: string };",
					"class Editor {",
					"  set(input: TextAreaElement) { return input.value + input.value; }",
					"  clear(input: TextAreaElement) { return input.value + input.value; }",
					"  length(input: TextAreaElement) { return input.value + input.value; }",
					"  read(input: TextAreaElement) { return input.value + input.value; }",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const hints = violations
			.filter((item) => item.message().includes("share parameter set"))
			.map((item) => item.hint());

		expect({
			count: hints.length,
			hint: hints[0],
		}).toEqual({
			count: 1,
			hint: expect.stringContaining("name:type"),
		});
		expect(hints[0]).toContain("parameter order");
	});

	test("reports Python class composition through relative imports", () => {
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
				reporting_root: process.cwd(),
			}),
			PYTHON_COMPOSITION_FILES,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(violations.map((item) => item.message())).toContain(
			"class composition is too deep (found 4 levels): Root -> Middle -> Leaf -> End",
		);
	});
});
