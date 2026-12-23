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

describe("Python protocol downcast boundaries", () => {
	test("resolves a qualified Protocol import when detecting implementation downcasts", () => {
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
					"import typing as typing_module",
					"class StoreContract(typing_module.Protocol):",
					"    def load(self, key: str) -> str: ...",
					"class SqlStore(StoreContract):",
					"    def load(self, key: str) -> str: return key",
					"    def sql_transaction(self) -> None: pass",
					"class Loader:",
					"    def load(self, store: StoreContract, key: str) -> str:",
					"        if isinstance(store, SqlStore): return store.sql_transaction()",
					"        return store.load(key)",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "protocol-downcast-to-implementation")).toHaveLength(1);
	});

	test("does not report Python downcasts when the branch uses only Protocol members", () => {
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
					"from typing import Protocol",
					"class StoreContract(Protocol):",
					"    def load(self, key: str) -> str: ...",
					"class SqlStore(StoreContract):",
					"    def load(self, key: str) -> str: return key",
					"class Loader:",
					"    def load(self, store: StoreContract, key: str) -> str:",
					"        if isinstance(store, SqlStore): return store.load(key)",
					"        return store.load(key)",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "protocol-downcast-to-implementation")).toHaveLength(0);
	});

	test("does not treat a deferred Python lambda as a downcast operation", () => {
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
					"from typing import Protocol",
					"class StoreContract(Protocol):",
					"    def load(self, key: str) -> str: ...",
					"class SqlStore(StoreContract):",
					"    def load(self, key: str) -> str: return key",
					"    def transaction(self) -> None: pass",
					"class Loader:",
					"    def load(self, store: StoreContract, key: str) -> str:",
					"        if isinstance(store, SqlStore):",
					"            deferred = lambda: store.transaction()",
					"        return store.load(key)",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "protocol-downcast-to-implementation")).toHaveLength(0);
	});

	test("does not treat a nested function body as an executed downcast branch", () => {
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
					"from typing import Protocol",
					"class StoreContract(Protocol):",
					"    def load(self, key: str) -> str: ...",
					"class SqlStore(StoreContract):",
					"    def load(self, key: str) -> str: return key",
					"    def sql_transaction(self) -> None: pass",
					"class Loader:",
					"    def load(self, store: StoreContract) -> str:",
					"        if isinstance(store, SqlStore):",
					"            def defer_transaction() -> None:",
					"                store.sql_transaction()",
					"        return store.load('key')",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "protocol-downcast-to-implementation")).toHaveLength(0);
	});

	test("does not report Python narrowing against an unrelated implementation", () => {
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
					"from typing import Protocol",
					"class StoreContract(Protocol):",
					"    def load(self, key: str) -> str: ...",
					"class SqlStore:",
					"    def load(self, key: str) -> str: return key",
					"    def sql_transaction(self) -> None: pass",
					"class Loader:",
					"    def load(self, store: StoreContract, key: str) -> str:",
					"        if isinstance(store, SqlStore): return store.sql_transaction()",
					"        return store.load(key)",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "protocol-downcast-to-implementation")).toHaveLength(0);
	});

	test("does not treat an arbitrary predicate as the built-in isinstance", () => {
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
					"from typing import Protocol",
					"class StoreContract(Protocol):",
					"    def load(self, key: str) -> str: ...",
					"class SqlStore(StoreContract):",
					"    def load(self, key: str) -> str: return key",
					"    def sql_transaction(self) -> None: pass",
					"class Loader:",
					"    def load(self, store: StoreContract) -> str:",
					"        if matches_type(store, SqlStore): return store.sql_transaction()",
					'        return store.load("key")',
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "protocol-downcast-to-implementation")).toHaveLength(0);
	});

	test("does not treat a locally shadowed isinstance name as the built-in", () => {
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
					"from typing import Protocol",
					"class StoreContract(Protocol):",
					"    def load(self, key: str) -> str: ...",
					"class SqlStore(StoreContract):",
					"    def load(self, key: str) -> str: return key",
					"    def sql_transaction(self) -> None: pass",
					"class Loader:",
					"    def load(self, store: StoreContract) -> str:",
					"        isinstance = self.custom_check",
					"        if isinstance(store, SqlStore): return store.sql_transaction()",
					'        return store.load("key")',
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "protocol-downcast-to-implementation")).toHaveLength(0);
	});

	test("does not resolve a Python local constructor parameter as the project class", () => {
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
					"from typing import Protocol",
					"class StoreContract(Protocol):",
					"    def load(self, key: str) -> str: ...",
					"class SqlStore(StoreContract):",
					"    def load(self, key: str) -> str: return key",
					"    def sql_transaction(self) -> None: pass",
					"class Loader:",
					"    def load(self, store: StoreContract, SqlStore: type[StoreContract]) -> str:",
					"        if isinstance(store, SqlStore): return store.sql_transaction()",
					'        return store.load("key")',
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "protocol-downcast-to-implementation")).toHaveLength(0);
	});
});
