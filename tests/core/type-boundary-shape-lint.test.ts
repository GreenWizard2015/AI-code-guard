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
import "src/rules/typescript/syntax-rules/types/rest_union/rest_union_rule";
import "src/rules/typescript/syntax-rules/runtime/type_script_basic_rules";

describe("coding-lint duplicate type shapes", () => {
	test("reports TypeScript declarations with the same sorted field shape", () => {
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
				"duplicate-types.ts": [
					"type JsonResponse = { content: Record<string, unknown>; };",
					"type TextResponse = { content: Record<string, unknown>; };",
					"type ReorderedResponse = { value: string; content: Record<string, unknown>; };",
					"type DifferentResponse = { content: string; };",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(violations.map((item) => ({ rule_id: item.rule_id(), message: item.message() }))).toContainEqual({
			rule_id: "duplicate-type-shape",
			message: "duplicate type shape: JsonResponse, TextResponse",
		});
	});

	test("reports Python classes with the same field shape", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"duplicate-types.py": [
					"from dataclasses import dataclass",
					"@dataclass",
					"class CompletionContext:",
					"    tab_id: str",
					"    call_id: str",
					"    result: str",
					"    error: str",
					"@dataclass",
					"class CompletionErrorContext:",
					"    error: str",
					"    result: str",
					"    call_id: str",
					"    tab_id: str",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(violations.map((item) => ({ rule_id: item.rule_id(), message: item.message() }))).toContainEqual({
			rule_id: "duplicate-type-shape",
			message: "duplicate type shape: CompletionContext, CompletionErrorContext",
		});
	});

	test("keeps Python wrappers with different native bases distinct", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"json-value-states.py": [
					"class JsonObjectState(dict):",
					"    present: bool",
					"class JsonStringState(str):",
					"    present: bool",
					"class JsonListState(list):",
					"    present: bool",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(violations.filter((item) => item.rule_id() === "duplicate-type-shape")).toHaveLength(0);
	});

	test("keeps TypeScript declarations with different native bases distinct", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"native-base-types.ts": [
					"interface JsonValue extends Record<string, unknown> {",
					"  present: boolean;",
					"}",
					"interface StringValue extends String {",
					"  present: boolean;",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(violations.filter((item) => item.rule_id() === "duplicate-type-shape")).toHaveLength(0);
	});
});
