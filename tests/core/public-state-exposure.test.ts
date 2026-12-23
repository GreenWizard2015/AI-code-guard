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
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("public state exposure", () => {
	test("reports public fields typed with aliased mutable collections", () => {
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
				reporting_root: process.cwd(),
			}),
			{
				"registry.py": [
					"from collections import UserList as EntryList",
					"class Registry:",
					"    entries: EntryList[str]",
					"    def __init__(self, entries: EntryList[str]) -> None:",
					"        self.entries = entries",
					"    def entry_count(self) -> int:",
					"        return len(self.entries)",
					"    def contains_entry(self, candidate: str) -> bool:",
					"        return candidate in self.entries",
				].join("\n"),
				"qualified_registry.py": [
					"import collections",
					"class QualifiedRegistry:",
					"    entries: collections.UserList[str]",
					"    def __init__(self, entries: collections.UserList[str]) -> None:",
					"        self.entries = entries",
					"    def entry_count(self) -> int:",
					"        return len(self.entries)",
					"    def contains_entry(self, candidate: str) -> bool:",
					"        return candidate in self.entries",
				].join("\n"),
				"sequence_registry.py": [
					"from typing import MutableSequence as EntrySequence",
					"class SequenceRegistry:",
					"    entries: EntrySequence[str]",
					"    def __init__(self, entries: EntrySequence[str]) -> None:",
					"        self.entries = entries",
					"    def entry_count(self) -> int:",
					"        return len(self.entries)",
					"    def contains_entry(self, candidate: str) -> bool:",
					"        return candidate in self.entries",
				].join("\n"),
				"typed_registry.py": [
					"from collections import UserList",
					"from typing import TypeAlias",
					"EntryList: TypeAlias = UserList[str]",
					"class TypedRegistry:",
					"    entries: EntryList",
					"    def __init__(self, entries: EntryList) -> None:",
					"        self.entries = entries",
					"    def entry_count(self) -> int:",
					"        return len(self.entries)",
					"    def contains_entry(self, candidate: str) -> bool:",
					"        return candidate in self.entries",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const exposed_files = new Map<string, number>();
		for (const violation of violations.filter((item) => item.rule_id() === "public-state-exposure")) {
			const file = violation.file();
			exposed_files.set(file, (exposed_files.get(file) ?? 0) + 1);
		}
		expect({
			count: exposed_files.size,
			qualified_registry: exposed_files.get("qualified_registry.py"),
			registry: exposed_files.get("registry.py"),
			sequence_registry: exposed_files.get("sequence_registry.py"),
			typed_registry: exposed_files.get("typed_registry.py"),
		}).toEqual({ count: 4, qualified_registry: 1, registry: 1, sequence_registry: 1, typed_registry: 1 });
	});

	test("reports externally mutable collection fields in TypeScript and Python", () => {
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
				reporting_root: process.cwd(),
			}),
			{
				"registry.ts": "class Registry { public items: Map<string, Item>; }",
				"registry.py":
					"class Registry:\n    items: dict[str, Item]\n\n    def read(self) -> None:\n        return None",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(violations.filter((item) => item.rule_id() === "public-state-exposure").map((item) => item.file())).toEqual([
			"registry.py",
			"registry.ts",
		]);
	});

	test("allows owned mutable fields and immutable contract views", () => {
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
				reporting_root: process.cwd(),
			}),
			{
				"registry.ts": [
					"interface RegistryContract { items: Map<string, Item>; }",
					"class Registry {",
					"  private items: Map<string, Item>;",
					"  protected values: Set<Item>;",
					"  public readonly snapshot: Map<string, Item>;",
					"}",
				].join("\n"),
				"registry.py": [
					"from typing import Protocol",
					"class RegistryContract(Protocol):",
					"    items: dict[str, Item]",
					"class Registry:",
					"    _items: dict[str, Item]",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(violations.filter((item) => item.rule_id() === "public-state-exposure")).toHaveLength(0);
	});
});
