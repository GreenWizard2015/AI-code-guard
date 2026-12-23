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
import { INVALID_POLICY_SOURCES } from "tests/bridge/ts/core/constants";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("syntax policy integration", () => {
	test("reports invalid defaults, aliases, overloads, and contracts", () => {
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
			INVALID_POLICY_SOURCES,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const messages = violations.map((violation) => violation.message());
		const contract_field_violations = violations.filter((violation) => violation.rule_id() === "contract-fields");
		const contract_field_messages = new Set(contract_field_violations.map((violation) => violation.message()));

		expect({
			complex_defaults: messages.filter((message) => message === "avoid complex default parameter values").length,
			bare_aliases: messages.filter((message) => message === "avoid bare type aliases").length,
			empty_contracts: messages.filter((message) => message === "avoid empty protocols and interfaces").length,
			constructor_fields: messages.filter((message) => message === "declare TypeScript constructor fields explicitly")
				.length,
			visibility: messages.some((message) => message === "class members must declare visibility explicitly"),
			parameter_property: violations.filter((violation) => violation.rule_id() === "typescript-parameter-property")
				.length,
			contract_fields: {
				protocol_cache: contract_field_messages.has('protocol "UserStore" must not declare mutable field "cache"'),
				protocol_enabled: contract_field_messages.has('protocol "UserStore" must not declare mutable field "enabled"'),
				interface_cache: contract_field_messages.has('interface "UserStore" must not declare any field "cache"'),
				count: contract_field_violations.length,
			},
			unrelated_method_rule: messages.includes("avoid methods without a class"),
		}).toEqual({
			complex_defaults: 2,
			bare_aliases: 2,
			empty_contracts: 2,
			constructor_fields: 2,
			visibility: true,
			parameter_property: 2,
			contract_fields: {
				protocol_cache: true,
				protocol_enabled: true,
				interface_cache: true,
				count: 3,
			},
			unrelated_method_rule: false,
		});
	});

	test("accepts primitive defaults, structural aliases, and contract methods", () => {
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
				"valid.ts": [
					'function build(name = "", count = 0, enabled = false, value = null, values = [], options = {}) {}',
					"type RuntimeShape = { value: string };",
					"interface ServiceContract { run(): void; }",
				].join("\n"),
				"valid.py": [
					'def build(name = "", count = 0, enabled = False, value = None, values = [], options = {}):',
					"    return name, count, enabled, value, values, options",
					"",
					"from typing import Protocol",
					"class ServiceContract(Protocol):",
					"    def run(self) -> None: ...",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const restricted_messages = [
			"avoid complex default parameter values",
			"avoid bare type aliases",
			"avoid empty protocols and interfaces",
			"declare TypeScript constructor fields explicitly",
			"class members must declare visibility explicitly",
		];

		expect(violations.filter((violation) => restricted_messages.includes(violation.message()))).toEqual([]);
	});

	test("rejects getters in TypeScript interface contracts", () => {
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
				"src/contracts.ts": ["interface SourceContract {", "    get path(): string;", "    text(): string;", "}"].join(
					"\n",
				),
			},
			(configuration, options, mode) => configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((violation) => violation.rule_id() === "typescript-contract-getter")).toHaveLength(1);
	});

	test("reports only the return-only local assignment", () => {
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
				"src/value.ts": "export function value(): string { const result = source; return result; }",
				"src/used-before-return.ts": [
					"export function value(): string {",
					"  const result = source;",
					"  consume(result);",
					"  return result;",
					"}",
				].join("\n"),
				"src/returned-computation.ts": "export function value(): string { return source.trim(); }",
			},
			(configuration, options, mode) => configuration.lint_report(options, mode).report.violations,
		);
		expect(
			violations
				.filter((violation) => violation.rule_id() === "pointless-assignment")
				.map((violation) => `${violation.file()}:${violation.line()}`),
		).toEqual(["src/value.ts:1"]);
	});
});
