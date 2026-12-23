import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("TypeScript rule source shapes", () => {
	test("reports behavior-bearing inline return types", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.collect_fixture_violations_with(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new InMemoryFileIO(),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"inline-result.ts": [
					"export function create_result(): { value(): string } {",
					'    return { value: () => "ready" };',
					"}",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "typescript-dictionary-return")).toHaveLength(1);
	});

	test("reports behavior-bearing return aliases imported from another source file", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.collect_fixture_violations_with(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new InMemoryFileIO(),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"contract.ts": ["export type StatusView = { label(): string };"].join("\n"),
				"consumer.ts": [
					'import { StatusView as ImportedStatusView } from "./contract";',
					"export function create_status_view(): ImportedStatusView {",
					"    return { label: () => 'ready' };",
					"}",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "typescript-dictionary-return")).toHaveLength(1);
	});

	test("reports qualified TypeScript utility type operations", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.collect_fixture_violations_with(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new InMemoryFileIO(),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"qualified-operation.ts": [
					"type Source = { id: string };",
					"declare namespace Contracts { type Pick<T, K extends keyof T> = { [P in K]: T[P] }; }",
					"type SelectedSource = Contracts.Pick<Source, 'id'>;",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "typescript-type-operation")).toHaveLength(1);
	});

	test("keeps project utility checks active beside the external AST API boundary", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.collect_fixture_violations_with(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new InMemoryFileIO(),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"typescript-adapter.ts": [
					'import type ts from "typescript";',
					"interface TypeScriptModuleAdapterProtocol extends Pick<typeof ts,",
					'  "isIdentifier" | "isStringLiteral" | "isSourceFile" | "isTypeNode"> {}',
				].join("\n"),
				"project-pick.ts": [
					"interface UserContract { id: string; }",
					"interface UserViewProtocol { read(): Pick<UserContract, 'id'>; }",
				].join("\n"),
				"lookalike.ts": [
					"interface TypeScriptModuleAdapterProtocol extends Pick<LocalApi, 'first' | 'second' | 'third' | 'fourth'> {}",
					"type AdapterSelection = Pick<LocalApi, 'first' | 'second' | 'third' | 'fourth'>;",
				].join("\n"),
			},
		);
		const boundary_operations = violations.filter(
			(item) => item.file() === "typescript-adapter.ts" && item.rule_id() === "typescript-type-operation",
		).length;
		const project_operations = violations.filter(
			(item) => item.file() === "project-pick.ts" && item.rule_id() === "typescript-type-operation",
		).length;
		const lookalike_operations = violations.filter(
			(item) => item.file() === "lookalike.ts" && item.rule_id() === "typescript-type-operation",
		).length;
		expect({ boundary_operations, project_operations, lookalike_operations }).toEqual({
			boundary_operations: 0,
			project_operations: 1,
			lookalike_operations: 1,
		});
	});

	test("does not treat a generic type parameter as a project contract", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.collect_fixture_violations_with(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new InMemoryFileIO(),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{ "generic-operation.ts": 'type Selected<T> = Pick<T, "id">;' },
		);

		expect(violations.filter((item) => item.rule_id() === "typescript-type-operation")).toHaveLength(0);
	});

	test("accepts parenthesized Callable aliases and reports nested generic types once", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.collect_fixture_violations_with(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new InMemoryFileIO(),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"parenthesized-types.ts": [
					"type CallableHandler = ((value: string) => void);",
					"type Stored = Promise<(Array<Set<Result>>)>;",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "callable-type-alias")).toHaveLength(0);
		expect(violations.filter((item) => item.rule_id() === "nested-generic-type")).toHaveLength(1);
	});
});
