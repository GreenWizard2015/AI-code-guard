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

describe("single-item array state analysis", () => {
	test("detects single-item array results and ordinary path indexing", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const lint_configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const violations = fixture
			.with_lint_request(
				lint_configuration,
				{
					"guarded-node-array-argument.ts": [
						"function first_argument(node: { arguments: readonly unknown[] }): unknown {",
						"  const argument = node.arguments.at(0);",
						"  if (argument === undefined) { return undefined; }",
						"  return argument;",
						"}",
					].join("\n"),
					"destructured-result.ts": [
						"interface UserRecord { user_id: string; }",
						"function find_users(owner_id: string): UserRecord[] {",
						"  if (owner_id.length > 0) {",
						"    return [{ user_id: owner_id }];",
						"  }",
						"  return [];",
						"}",
						'const [user] = find_users("owner-17");',
						'const [, later_user] = find_users("owner-19");',
						"console.log(user?.user_id);",
						"function list_users(): UserRecord[] {",
						'  return [{ user_id: "first" }, { user_id: "second" }];',
						"}",
						"const [first_user] = list_users();",
					].join("\n"),
					"destructured-call-alias.ts": [
						"interface UserRecord { user_id: string; }",
						"function find_users(owner_id: string): UserRecord[] {",
						"  if (owner_id.length > 0) {",
						"    return [{ user_id: owner_id }];",
						"  }",
						"  return [];",
						"}",
						"const get_users = find_users;",
						'const [user] = get_users("owner-17");',
					].join("\n"),
					"destructured-conditional.ts": [
						"interface UserRecord { user_id: string; }",
						"function find_users(owner_id: string): UserRecord[] {",
						"  return owner_id.length > 0 ? [{ user_id: owner_id }] : [];",
						"}",
						'const [user] = find_users("owner-17");',
						'const indexed_user = find_users("owner-18")[0];',
					].join("\n"),
					"collection-index.ts": [
						'function find_value(): string[] { return ["value"]; }',
						"const result = find_value()[0];",
						'const path_parts = "root/file.py".split("/");',
						"const file_name = path_parts[path_parts.length - 1];",
						"const root_part = path_parts[0];",
						"console.log(result, file_name, root_part);",
					].join("\n"),
				},
				(production_lint_configuration, options, mode) =>
					production_lint_configuration.lint_report(options, mode).report.violations,
			)
			.filter((item) => item.rule_id() === "single-item-array-state");

		const locations = violations.map((item) => `${item.file()}:${item.line()}`).sort();
		expect({ count: locations.length, locations: locations.join("\n") }).toEqual({
			count: 7,
			locations:
				"collection-index.ts:2\ndestructured-call-alias.ts:9\ndestructured-conditional.ts:5\ndestructured-conditional.ts:6\ndestructured-result.ts:14\ndestructured-result.ts:8\ndestructured-result.ts:9",
		});
	});

	test("detects access through call aliases and direct array return types", () => {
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
					reporting_root: PROJECT_ROOT,
				}),
				{
					"non-null-index.ts": [
						'function values(): string[] { return ["value"]; }',
						"const get_values = values!;",
						"const candidate = get_values()[0];",
					].join("\n"),
					"non-null-at.ts": [
						'function values(): string[] { return ["value"]; }',
						"const get_values = values!;",
						"const candidate = get_values().at(0);",
					].join("\n"),
					"parenthesized.ts": [
						'function values(): string[] { return ["value"]; }',
						"const get_values = (values);",
						"const candidate = get_values()[0];",
					].join("\n"),
					"type-alias.ts": [
						"type Values = string[];",
						'function values(): Values { return ["value"]; }',
						"const candidate = values()[0];",
					].join("\n"),
					"readonly.ts": [
						"function get_items(): readonly string[] {",
						"  return ['item'];",
						"}",
						"const first_item = get_items()[0];",
					].join("\n"),
					"indexed-result.ts": ['function values(): string[] { return ["value"]; }', "const item = values()[0];"].join(
						"\n",
					),
					"at-result.ts": ['function values(): string[] { return ["value"]; }', "const item = values().at(0);"].join(
						"\n",
					),
					"arguments-unpack.ts": [
						"declare const source: { arguments: unknown[]; entries: unknown[] };",
						"const [context] = source.arguments;",
						"const [entry] = source.entries;",
					].join("\n"),
					"nonzero-at-result.ts": [
						'function values(): string[] { return ["value"]; }',
						"const item = values().at(1);",
					].join("\n"),
				},
				(production_lint_configuration, options, mode) =>
					production_lint_configuration.lint_report(options, mode).report.violations,
			)
			.filter((item) => item.rule_id() === "single-item-array-state");
		const locations = violations.map((item) => `${item.file()}:${item.line()}`).sort();
		expect({ count: locations.length, locations: locations.join("\n") }).toEqual({
			count: 9,
			locations:
				"arguments-unpack.ts:2\narguments-unpack.ts:3\nat-result.ts:2\nindexed-result.ts:2\nnon-null-at.ts:3\nnon-null-index.ts:3\nparenthesized.ts:3\nreadonly.ts:4\ntype-alias.ts:3",
		});
	});

	test("resolves readonly and qualified aliases without leaking across files", () => {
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
					reporting_root: PROJECT_ROOT,
				}),
				{
					"readonly-alias.ts": [
						"type InnerValues = readonly string[];",
						"type Values = InnerValues;",
						"type GenericValues = Readonly<string[]>;",
						'function values(): Values { return ["value"]; }',
						'function generic_values(): GenericValues { return ["value"]; }',
						"const first_value = values()[0];",
						"const first_generic_value = generic_values()[0];",
					].join("\n"),
					"nested-readonly-alias.ts": [
						"type Items = Array<string>;",
						"type Values = Readonly<Items>;",
						'function values(): Values { return ["value"]; }',
						"const first_value = values()[0];",
					].join("\n"),
					"generic-alias.ts": [
						"type Values = ReadonlyArray<string>;",
						'function values(): Values { return ["value"]; }',
						"const candidate = values().at(0);",
					].join("\n"),
					"qualified-alias.ts": [
						"namespace Domain { export type Values = string[]; }",
						'function values(): Domain.Values { return ["value"]; }',
						"const candidate = values()[0];",
					].join("\n"),
					"array-alias-source.ts": [
						"type Values = string[];",
						'function values(): Values { return ["value"]; }',
						"const first_value = values()[0];",
					].join("\n"),
					"array-alias-consumer.ts": [
						'function values(): Values { return ["value"]; }',
						"const first_value = values()[0];",
					].join("\n"),
					"builtin-array-types.ts": [
						'function mutable_values(): Array<string> { return ["value"]; }',
						'function readonly_values(): ReadonlyArray<string> { return ["value"]; }',
						"const first_mutable = mutable_values()[0];",
						"const first_readonly = readonly_values()[0];",
					].join("\n"),
					"scalar-alias.ts": [
						"type Scalar = string;",
						'function scalar(): Scalar { return "value"; }',
						"const first_character = scalar()[0];",
					].join("\n"),
				},
				(production_lint_configuration, options, mode) =>
					production_lint_configuration.lint_report(options, mode).report.violations,
			)
			.filter((item) => item.rule_id() === "single-item-array-state");
		const locations = violations.map((item) => `${item.file()}:${item.line()}`).sort();
		const consumer_locations = violations
			.filter((item) => item.file() === "array-alias-consumer.ts")
			.map((item) => `${item.file()}:${item.line()}`);
		expect({
			location_count: locations.length,
			locations: locations.join("\n"),
			consumer_locations: consumer_locations.join("\n"),
		}).toEqual({
			location_count: 8,
			locations:
				"array-alias-source.ts:3\nbuiltin-array-types.ts:3\nbuiltin-array-types.ts:4\ngeneric-alias.ts:3\nnested-readonly-alias.ts:4\nqualified-alias.ts:3\nreadonly-alias.ts:6\nreadonly-alias.ts:7",
			consumer_locations: "",
		});
	});
});
