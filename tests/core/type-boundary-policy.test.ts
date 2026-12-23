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
import { PROTOCOL_REFERENCE_FILES } from "tests/core/constants/ast_nodes/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("type boundary policies", () => {
	test("reports nested types, unsafe field mutation, and missing visibility", () => {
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
				"inline-generics.ts": [
					"type Result = Promise<{ id: string; value: number }>;",
					"type Items = Array<{ id: string }>;;",
					"type Wrapped = Promise<({ id: string })>;",
				].join("\n"),
				"inline-generics.py": ["def load(items: list[dict[str, int]]) -> None:", "    pass"].join("\n"),
				"nested-return.py": ["def read_rows(source: str) -> list[dict[str, str]]:", "    return []"].join("\n"),
				...PROTOCOL_REFERENCE_FILES,
				"mutable.ts": [
					"class Service {",
					"  value = 0;",
					"  constructor() { this.value = 1; }",
					"  update() { this.value = 2; }",
					"}",
				].join("\n"),
				"mutable-computed.ts": [
					"class Service {",
					"  private value: number = 0;",
					"  update(next: number) {",
					"    this['value'] = next;",
					"    const field_name = 'value';",
					"    this[field_name] = next;",
					"  }",
					"}",
				].join("\n"),
				"visibility.ts": [
					"class Service {",
					"  value = 0;",
					"  run() { return this.value; }",
					"  private hidden() {}",
					"}",
				].join("\n"),
				"accessors.ts": [
					"class Account {",
					'  get name(): string { return "account"; }',
					"  set name(value: string) { void value; }",
					"}",
				].join("\n"),
				"tests/visibility.test.ts": ["class TestService {", "  value = 0;", "  run() { return this.value; }", "}"].join(
					"\n",
				),
				"object.ts": ["function create_tools() {", "  return {", "    run() { return true; },", "  };", "}"].join("\n"),
				"mutable-fields.ts": ["class Service {", "  public value = 0;", "  public readonly stable = 1;", "}"].join(
					"\n",
				),
				"tests/inline-generic-type.test.ts": [
					"test.each<{",
					"  name: string;",
					"  files: Record<string, string>;",
					"  expected_count: number;",
					"  included: string[];",
					"  excluded: string[];",
					'}>([])("case", () => {});',
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const diagnostics = {
			inline_generic_files: violations
				.filter((violation) => violation.message() === "avoid inline object types in generic arguments")
				.map((violation) => violation.file()),
			nested_return_locations: violations
				.filter((violation) => violation.file() === "nested-return.py" && violation.rule_id() === "inline-generic-type")
				.map((violation) => `${violation.file()}:${violation.line()}`),
			mutation_files: violations
				.filter((violation) => violation.rule_id() === "object-field-write")
				.map((violation) => violation.file()),
			literal_field_access_locations: violations
				.filter(
					(violation) =>
						violation.rule_id() === "typescript-literal-object-access" && violation.file() === "mutable-computed.ts",
				)
				.map((violation) => `${violation.file()}:${violation.line()}`),
			visibility_files: violations
				.filter((violation) => violation.message() === "class members must declare visibility explicitly")
				.map((violation) => violation.file()),
			readonly_fields: {
				mutable: violations.some(
					(violation) =>
						violation.message() === "TypeScript class fields should be readonly" && violation.file() === "mutable.ts",
				),
				mutable_computed: violations.some(
					(violation) =>
						violation.message() === "TypeScript class fields should be readonly" &&
						violation.file() === "mutable-computed.ts",
				),
				visibility: violations.some(
					(violation) =>
						violation.message() === "TypeScript class fields should be readonly" &&
						violation.file() === "visibility.ts",
				),
				mutable_fields: violations.some(
					(violation) =>
						violation.message() === "TypeScript class fields should be readonly" &&
						violation.file() === "mutable-fields.ts",
				),
			},
			contract_boundary_files: violations
				.filter((violation) => violation.message() === 'class "ServicePort" has implementation type at boundary')
				.map((violation) => violation.file()),
			test_inline_generic_locations: violations
				.filter(
					(violation) =>
						violation.rule_id() === "inline-generic-type" && violation.file() === "tests/inline-generic-type.test.ts",
				)
				.map((violation) => `${violation.file()}:${violation.line()}`),
			test_visibility_reported: violations.some(
				(violation) =>
					violation.message() === "class members must declare visibility explicitly" &&
					violation.file() === "tests/visibility.test.ts",
			),
			readonly_file_count: violations.filter(
				(violation) => violation.message() === "TypeScript class fields should be readonly",
			).length,
		};

		expect(diagnostics).toEqual({
			inline_generic_files: expect.arrayContaining(["inline-generics.ts", "inline-generics.py"]),
			nested_return_locations: ["nested-return.py:1"],
			mutation_files: expect.arrayContaining(["mutable.ts"]),
			literal_field_access_locations: ["mutable-computed.ts:4"],
			visibility_files: expect.arrayContaining(["visibility.ts", "accessors.ts"]),
			contract_boundary_files: [],
			test_inline_generic_locations: ["tests/inline-generic-type.test.ts:1"],
			test_visibility_reported: false,
			readonly_fields: {
				mutable: true,
				mutable_computed: true,
				visibility: true,
				mutable_fields: true,
			},
			readonly_file_count: 4,
		});
	});

	test("allows interface references and object literals with behavior", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"ports.ts": "export interface ServicePort { run(): void; }",
				"consumer.ts": [
					"import type { ServicePort } from './ports';",
					"export class Consumer {",
					"  public constructor(private readonly service: ServicePort) {}",
					"}",
				].join("\n"),
				"object.ts": ["function create_tools() {", "  return { run() { return true; } };", "}"].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const rejected = [
			"avoid inline object types in generic arguments",
			"avoid nested generic types",
			"object-field-write",
			"class members must declare visibility explicitly",
			"TypeScript class fields should be readonly",
		];

		expect(
			violations.filter(
				(violation) => rejected.includes(violation.message()) || violation.rule_id() === "object-field-write",
			),
		).toEqual([]);
	});
});
