import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("public contract implementation fields", () => {
	test("reports public fields declared by TypeScript contract implementations", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const configuration = new LintRunConfiguration({
			source_io: new InMemoryProjectSourceIO(new Map(), project_context_adapters_1.node_path_adapter),
			file_io: new InMemoryFileIO(),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			configuration,
			{
				"store.ts": [
					"interface StoreContract { read(): string; }",
					"class Store implements StoreContract {",
					'  public state: string = "ready";',
					"  public read(): string { return this.state; }",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "public-field-on-contract-implementation")).toHaveLength(1);
	});

	test("reports public fields declared by Python protocol implementations", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const configuration = new LintRunConfiguration({
			source_io: new InMemoryProjectSourceIO(new Map(), project_context_adapters_1.node_path_adapter),
			file_io: new InMemoryFileIO(),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			configuration,
			{
				"store.py": [
					"from typing import Protocol",
					"class StoreContract(Protocol):",
					"    def read(self) -> str: ...",
					"class Store(StoreContract):",
					"    state: str",
					"    def read(self) -> str:",
					"        return self.state",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "public-field-on-contract-implementation")).toHaveLength(1);
	});

	test("reports field writes outside private own state in TypeScript and Python", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const configuration = new LintRunConfiguration({
			source_io: new InMemoryProjectSourceIO(new Map(), project_context_adapters_1.node_path_adapter),
			file_io: new InMemoryFileIO(),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			configuration,
			{
				"store_model.ts": [
					"class Store {",
					"  private _state: { value: string };",
					"  public constructor() { this._state = { value: 'ready' }; }",
					"  public update(): void { this._state.value = 'inside'; this.state = 'public'; createStore().state = 'temporary'; }",
					"}",
				].join("\n"),
				"store_factory.ts": [
					'import { Store } from "./store_model";',
					"export function createStore(): Store { return new Store(); }",
				].join("\n"),
				"use_store.ts": [
					'import { Store } from "./store_model";',
					"const store = new Store();",
					'store.state = "outside";',
					'store["state"] += "again";',
					"store.state++;",
				].join("\n"),
				"store.py": [
					"class Store:",
					"    def __init__(self) -> None:",
					"        self._state: dict[str, str] = {'value': 'ready'}",
					"    def update(self) -> None:",
					"        self._state.value = 'inside'",
					"        self.state = 'public'",
					"store = Store()",
					'store.state = "outside"',
					'store.state += "again"',
					'store["state"] = "third"',
					"Store().state = 'temporary'",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const expected_files = [
			"store.py",
			"store.py",
			"store.py",
			"store.py",
			"store_model.ts",
			"store_model.ts",
			"use_store.ts",
			"use_store.ts",
		];
		expect(violations.filter((item) => item.rule_id() === "object-field-write").map((item) => item.file())).toEqual(
			expected_files,
		);
	});

	test("allows private fields, internal assignments, and external reads", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const configuration = new LintRunConfiguration({
			source_io: new InMemoryProjectSourceIO(new Map(), project_context_adapters_1.node_path_adapter),
			file_io: new InMemoryFileIO(),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			configuration,
			{
				"store.ts": [
					"class Store {",
					"  private _state: { value: string };",
					'  public constructor() { this._state = { value: "ready" }; }',
					'  public update(): void { this._state.value = "inside"; }',
					"  public read(): string { return this._state.value; }",
					"}",
					"const store = new Store();",
					"store.read();",
				].join("\n"),
				"store.py": [
					"class Store:",
					"    _state: dict[str, str]",
					"    def update(self) -> None:",
					'        self._state.value = "inside"',
					"    def read(self) -> str:",
					"        return self._state",
					"store = Store()",
					"store.read()",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.filter((item) =>
				["public-field-on-contract-implementation", "object-field-write"].includes(item.rule_id()),
			),
		).toHaveLength(0);
	});
});
