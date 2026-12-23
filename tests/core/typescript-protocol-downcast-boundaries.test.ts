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

describe("TypeScript protocol downcast boundaries", () => {
	test("reports TypeScript downcasts that call an implementation-only member", () => {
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
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"functions.ts": [
					"interface StoreContract { load(key: string): string; }",
					"class SqlStore implements StoreContract {",
					"  public load(key: string): string { return key; }",
					"  public sql_transaction(): void {}",
					"}",
					"class Loader {",
					"  public load(store: StoreContract, key: string): string {",
					"    if (store instanceof SqlStore) { store.sql_transaction(); }",
					"    return store.load(key);",
					"  }",
					"}",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "protocol-downcast-to-implementation")).toHaveLength(1);
		expect(violations.filter((item) => item.rule_id() === "typescript-instanceof")).toHaveLength(0);
	});

	test("does not report a downcast when the branch only calls contract members", () => {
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
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"functions.ts": [
					"interface StoreContract { load(key: string): string; }",
					"class SqlStore implements StoreContract { public load(key: string): string { return key; } }",
					"class Loader {",
					"  public load(store: StoreContract, key: string): string {",
					"    if (store instanceof SqlStore) { return store.load(key); }",
					"    return store.load(key);",
					"  }",
					"}",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "protocol-downcast-to-implementation")).toHaveLength(0);
	});

	test("does not treat a check against an unrelated external class as a project downcast", () => {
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
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"functions.ts": [
					"interface StoreContract { load(key: string): string; }",
					"class Loader {",
					"  public load(store: StoreContract, key: string): string {",
					"    if (store instanceof Date) { return key; }",
					"    return store.load(key);",
					"  }",
					"}",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "protocol-downcast-to-implementation")).toHaveLength(0);
	});

	test("does not associate a shadowed local value with the contract parameter", () => {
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
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"functions.ts": [
					"interface StoreContract { load(key: string): string; }",
					"class SqlStore implements StoreContract {",
					"  public load(key: string): string { return key; }",
					"  public sql_transaction(): void {}",
					"}",
					"class Loader {",
					"  public load(store: StoreContract, key: string): string {",
					"    {",
					"      const store: SqlStore = new SqlStore();",
					"      if (store instanceof SqlStore) { store.sql_transaction(); }",
					"    }",
					"    return key;",
					"  }",
					"}",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "protocol-downcast-to-implementation")).toHaveLength(0);
	});

	test("does not resolve a TypeScript constructor parameter as the project class", () => {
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
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"functions.ts": [
					"interface StoreContract { load(key: string): string; }",
					"class SqlStore implements StoreContract {",
					"  public load(key: string): string { return key; }",
					"  public sql_transaction(): void {}",
					"}",
					"class Loader {",
					"  public load(store: StoreContract, SqlStore: new () => StoreContract): string {",
					"    if (store instanceof SqlStore) { store.sql_transaction(); }",
					'    return store.load("key");',
					"  }",
					"}",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "protocol-downcast-to-implementation")).toHaveLength(0);
	});

	test("does not treat a user class named Protocol as typing.Protocol", () => {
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
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"functions.py": [
					"class Protocol: pass",
					"class StoreContract(Protocol):",
					"    def load(self, key: str) -> str: ...",
					"class SqlStore(StoreContract):",
					"    def load(self, key: str) -> str: return key",
					"    def sql_transaction(self) -> None: pass",
					"class Loader:",
					"    def load(self, key: str) -> str:",
					"        store = SqlStore()",
					"        if isinstance(store, SqlStore): return store.sql_transaction()",
					"        return store.load(key)",
				].join("\n"),
			},
		);

		expect(
			violations.filter((item) =>
				["concrete-collaborator-created-per-operation", "protocol-downcast-to-implementation"].includes(item.rule_id()),
			),
		).toHaveLength(0);
	});
});
