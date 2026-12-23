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

describe("type contract policies", () => {
	test("reports every interface field, including readonly snapshots", () => {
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
				"io.ts": [
					"interface MutableStoreContract { cache: Map<string, string>; }",
					"interface FileEntry { readonly name: string; readonly is_file: boolean; }",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const contract_fields = violations.filter((violation) => violation.rule_id() === "contract-fields");
		const field_messages = contract_fields.map((violation) => violation.message());
		const contract_field_lines = contract_fields.map((violation) => violation.line());

		expect({
			field_count: contract_fields.length,
			mutable_store_line_count: contract_field_lines.filter((line) => line === 1).length,
			file_entry_line_count: contract_field_lines.filter((line) => line === 2).length,
		}).toEqual({ field_count: 3, mutable_store_line_count: 1, file_entry_line_count: 2 });
		expect({
			mutable_store_cache: field_messages.includes(
				'interface "MutableStoreContract" must not declare any field "cache"',
			),
			file_entry_name: field_messages.includes('interface "FileEntry" must not declare any field "name"'),
			file_entry_is_file: field_messages.includes('interface "FileEntry" must not declare any field "is_file"'),
		}).toEqual({ mutable_store_cache: true, file_entry_name: true, file_entry_is_file: true });
	});

	test("reports invalid TypeScript and Python type contract shapes", () => {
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
				"alias.ts": "type AstClassNode = { base_class_name?: string; base_class_names?: string[]; };",
				"field-count.ts": [
					"type LargeType = {",
					Array.from({ length: 11 }, (_, index) => `  field_${index}: string;`).join("\n"),
					"};",
				].join("\n"),
				"field-count.py": [
					"class LargeType:",
					Array.from({ length: 11 }, (_, index) => `    field_${index}: str`).join("\n"),
				].join("\n"),
				"inline-union.ts": "type AstCallableReference = { kind: 'function' | 'method'; };",
				"array-state.ts": [
					"type Service = { value: string };",
					"function find_service(): Service[] { return []; }",
					"const service = find_service()[1];",
					"const at_service = find_service().at(0);",
				].join("\n"),
				"nullable.ts": [
					"export type AstStatementNode = {",
					"  kind: AstStatementKind;",
					"  line: number;",
					"  name?: string;",
					"  value_name?: string;",
					"  simple_alias?: boolean;",
					"  destructured?: boolean;",
					"};",
				].join("\n"),
				"union-contract.ts": [
					"type ViolationShapeBase = { file: string; line: number; };",
					"type ViolationShape =",
					"  | ViolationShapeBase",
					"  | (ViolationShapeBase & { readonly rule_id: string; readonly scope_category: RuleScopeCategory; });",
				].join("\n"),
				"qualified-union.ts": [
					"namespace ModelTypes { export type Node = { file: string; }; }",
					"type Candidate = ModelTypes.Node | (ModelTypes.Node & { line: number; });",
				].join("\n"),
				"state-union.ts": [
					"type UserLookup =",
					"  | { state: 'found'; user: User }",
					"  | { state: 'not-found'; reason: string };",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const reported_rules = violations.map((item) => `${item.file()}:${item.rule_id()}`);
		const reported_rule_set = new Set(reported_rules);
		const nullable_lines = violations
			.filter((item) => item.file() === "nullable.ts")
			.filter((item) => item.rule_id() === "nullable-domain-type")
			.map((item) => item.line());
		expect({
			count: nullable_lines.length,
			line_four: nullable_lines.includes(4),
			line_five: nullable_lines.includes(5),
			line_six: nullable_lines.includes(6),
			line_seven: nullable_lines.includes(7),
		}).toEqual({ count: 4, line_four: true, line_five: true, line_six: true, line_seven: true });
		expect({
			alias_type: reported_rule_set.has("alias.ts:typescript-singular-plural-alias"),
			type_field_count_ts: reported_rule_set.has("field-count.ts:type-field-count"),
			type_field_count_py: reported_rule_set.has("field-count.py:type-field-count"),
			inline_union: reported_rule_set.has("inline-union.ts:typescript-inline-union-type"),
			array_state: reported_rule_set.has("array-state.ts:single-item-array-state"),
			nullable_domain: reported_rule_set.has("nullable.ts:nullable-domain-type"),
			union_contract: reported_rule_set.has("union-contract.ts:typescript-union-contract-bypass"),
			qualified_union: reported_rule_set.has("qualified-union.ts:typescript-union-contract-bypass"),
			composite_state: reported_rule_set.has("state-union.ts:composite-state-type"),
		}).toEqual({
			alias_type: true,
			type_field_count_ts: true,
			type_field_count_py: true,
			inline_union: true,
			array_state: true,
			nullable_domain: true,
			union_contract: true,
			qualified_union: true,
			composite_state: true,
		});
	});

	test("accepts type contracts using named shapes and concrete state classes", () => {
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
					"type ClassName = string;",
					"type CallableKind = 'function' | 'method';",
					"type AstCallableReference = { kind: CallableKind; };",
					"interface ServiceContract { fetch(): Promise<Result>; }",
					"class FoundUser {}",
					"class MissingUser {}",
				].join("\n"),
				"valid.py": [
					"from typing import Protocol",
					"class ServiceContract(Protocol):",
					"    def fetch(self) -> Result: ...",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const forbidden_type_rules = [
			"typescript-singular-plural-alias",
			"type-field-count",
			"typescript-inline-union-type",
			"single-item-array-state",
			"nullable-domain-type",
			"typescript-union-contract-bypass",
			"composite-state-type",
		];

		expect(violations.filter((violation) => forbidden_type_rules.includes(violation.rule_id()))).toEqual([]);
	});
});
