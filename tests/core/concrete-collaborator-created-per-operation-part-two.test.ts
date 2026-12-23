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

describe("concrete collaborator creation", () => {
	test("ignores deferred, rebound, shadowed, unused, and injected Python collaborators", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const negative_python_scenarios = {
			"src/__init__.py": "",
			"src/protocols.py": [
				"from typing import Protocol",
				"class StoreContract(Protocol):",
				"    def load(self, key: str) -> str: ...",
			].join("\n"),
			"src/sql_store.py": [
				"from .protocols import StoreContract",
				"class SqlStore(StoreContract):",
				"    def load(self, key: str) -> str: return key",
			].join("\n"),
			"src/scenarios/__init__.py": "",
			"src/scenarios/deferred_loader.py": [
				"from ..sql_store import SqlStore",
				"class Loader:",
				"    def nested(self, key: str) -> str:",
				"        def later() -> str:",
				"            store = SqlStore()",
				"            return store.load(key)",
				"        return key",
				"    def lazy(self, key: str) -> str:",
				"        deferred = lambda: SqlStore().load(key)",
				"        return key",
			].join("\n"),
			"src/scenarios/rebound_before_contract.py": [
				"from ..protocols import StoreContract",
				"from ..sql_store import SqlStore",
				"class Loader:",
				"    def load(self, replacement: StoreContract, key: str) -> str:",
				"        store = SqlStore()",
				"        store = replacement",
				"        return store.load(key)",
			].join("\n"),
			"src/scenarios/shadowed_parameter.py": [
				"from ..sql_store import SqlStore",
				"class Loader:",
				"    def load(self, SqlStore, key: str) -> str:",
				"        store = SqlStore()",
				"        return store.load(key)",
			].join("\n"),
			"src/scenarios/reassigned_import_alias.py": [
				"from ..sql_store import SqlStore",
				"class Loader:",
				"    def load(self, factory, key: str) -> str:",
				"        SqlStore = factory",
				"        store = SqlStore()",
				"        return store.load(key)",
			].join("\n"),
			"src/scenarios/module_reassigned_import.py": [
				"from ..protocols import StoreContract",
				"from ..sql_store import SqlStore",
				"SqlStore = make_store()",
				"class Loader:",
				"    def load(self, key: str) -> str:",
				"        store: StoreContract = SqlStore()",
				"        return store.load(key)",
			].join("\n"),
			"injected_collaborator.py": [
				"from typing import Protocol",
				"class StoreContract(Protocol):",
				"    def load(self, key: str) -> str: ...",
				"class Loader:",
				"    def __init__(self, store: StoreContract) -> None:",
				"        self.store = store",
				"    def load(self, key: str) -> str:",
				"        return self.store.load(key)",
			].join("\n"),
			"constructor_owned_collaborator.py": [
				"from typing import Protocol",
				"class StoreContract(Protocol):",
				"    def load(self, key: str) -> str: ...",
				"class SqlStore(StoreContract):",
				"    def load(self, key: str) -> str: return key",
				"class Loader:",
				"    def __init__(self) -> None:",
				"        self.store: StoreContract = SqlStore()",
				"    def load(self, key: str) -> str:",
				"        return self.store.load(key)",
			].join("\n"),
			"unused_construction.py": [
				"from typing import Protocol",
				"class StoreContract(Protocol):",
				"    def load(self, key: str) -> str: ...",
				"class SqlStore(StoreContract):",
				"    def load(self, key: str) -> str: return key",
				"class Loader:",
				"    def load(self, key: str) -> str:",
				"        SqlStore()",
				"        return key",
			].join("\n"),
			"overwritten_instance.py": [
				"from typing import Protocol",
				"class StoreContract(Protocol):",
				"    def load(self, key: str) -> str: ...",
				"class SqlStore(StoreContract):",
				"    def load(self, key: str) -> str: return key",
				"class Loader:",
				"    def load(self, replacement: StoreContract, key: str) -> str:",
				"        store = SqlStore()",
				"        store = replacement",
				"        return store.load(key)",
			].join("\n"),
			"locally_shadowed_import.py": [
				"from typing import Protocol",
				"class StoreContract(Protocol):",
				"    def load(self, key: str) -> str: ...",
				"class SqlStore(StoreContract):",
				"    def load(self, key: str) -> str: return key",
				"class Loader:",
				"    def load(self, factory: type[StoreContract], key: str) -> str:",
				"        SqlStore = factory",
				"        store = SqlStore()",
				"        return store.load(key)",
			].join("\n"),
			"module_name_rebinding.py": [
				"from typing import Protocol",
				"class StoreContract(Protocol):",
				"    def load(self, key: str) -> str: ...",
				"class SqlStore(StoreContract):",
				"    def load(self, key: str) -> str: return key",
				"SqlStore = store_factory",
				"class Loader:",
				"    def load(self, key: str) -> str:",
				"        store = SqlStore()",
				"        return store.load(key)",
			].join("\n"),
		};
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
			negative_python_scenarios,
		);

		expect(
			violations
				.filter((item) => item.rule_id() === "concrete-collaborator-created-per-operation")
				.map((item) => `${item.file()}:${item.line()}`),
		).toEqual([]);
	});

	test("resolves an aliased Protocol import when detecting concrete construction", () => {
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
					"from typing import Protocol as ContractBase",
					"class StoreContract(ContractBase):",
					"    def load(self, key: str) -> str: ...",
					"class SqlStore(StoreContract):",
					"    def load(self, key: str) -> str: return key",
					"class Loader:",
					"    def load(self, key: str) -> str:",
					"        store: StoreContract = SqlStore()",
					"        return store.load(key)",
				].join("\n"),
			},
		);

		expect(
			violations
				.filter((item) => item.rule_id() === "concrete-collaborator-created-per-operation")
				.map((item) => `${item.file()}:${item.line()}`),
		).toEqual(["functions.py:8"]);
	});

	test("reports implementation-only calls after a Python protocol downcast", () => {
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
					"    def load(self, store: StoreContract, key: str) -> str:",
					"        if isinstance(store, SqlStore): return store.sql_transaction()",
					"        return store.load(key)",
				].join("\n"),
			},
		);

		expect(
			violations
				.filter((item) => item.rule_id() === "protocol-downcast-to-implementation")
				.map((item) => `${item.file()}:${item.line()}`),
		).toEqual(["functions.py:9"]);
		expect(
			violations
				.filter((item) => item.rule_id() === "python-isinstance")
				.map((item) => `${item.file()}:${item.line()}`),
		).toEqual([]);
	});
});
