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
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("unused symbol rules", () => {
	test("counts inherited abstract method dispatch as usage of concrete overrides", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new InMemoryFileIO(), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{
				"src/base_rule.ts": [
					"export abstract class BaseRule {",
					"  protected abstract collect(): string[];",
					"  protected grouped(): string[][] {",
					"    return [this.collect()];",
					"  }",
					"}",
				].join("\n"),
				"src/first_rule.ts": [
					"import { BaseRule } from './base_rule';",
					"export class FirstRule extends BaseRule { protected collect(): string[] { return []; } }",
				].join("\n"),
				"src/second_rule.ts": [
					"import { BaseRule } from './base_rule';",
					"export class SecondRule extends BaseRule { protected collect(): string[] { return []; } }",
				].join("\n"),
				"src/third_rule.ts": [
					"import { BaseRule } from './base_rule';",
					"export class ThirdRule extends BaseRule { protected collect(): string[] { return []; } }",
				].join("\n"),
				"src/fourth_rule.ts": [
					"import { BaseRule } from './base_rule';",
					"export class FourthRule extends BaseRule { protected collect(): string[] { return []; } }",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations
				.filter((item) => item.rule_id() === "unused-callable" && item.message().includes(".collect"))
				.map((item) => item.file()),
		).toEqual([]);
	});

	test("reports unused TypeScript and Python declarations by language", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const files = {
			"source.ts": [
				"export class UnusedClass {}",
				"export class UsedClass {}",
				"export class FieldOwner {",
				"  public unused_field = 1;",
				"  public used_field = 2;",
				"}",
				"export const UNUSED_CONSTANT = 1;",
				"export const USED_CONSTANT = 2;",
				"let unused_state = 3;",
				"export type UnusedType = { value: string };",
				"export type UsedType = { value: string };",
			].join("\n"),
			"consumer.ts": [
				"import { FieldOwner, UsedClass, USED_CONSTANT, UsedType } from './source';",
				"const instance = new UsedClass();",
				"const owner = new FieldOwner();",
				"const value: UsedType = { value: String(USED_CONSTANT) };",
				"owner.used_field;",
				"instance;",
				"value;",
			].join("\n"),
			"source.py": [
				"from typing import TypeAlias",
				"class UnusedClass:",
				"    pass",
				"class UsedClass:",
				"    pass",
				"class FieldOwner:",
				"    unused_field: int = 1",
				"    _private_field: int = 2",
				"    used_field: int = 2",
				"",
				"    def read(self) -> int:",
				"        return self.used_field",
				"UNUSED_CONSTANT = 1",
				"USED_CONSTANT = 2",
				"unused_state = 3",
				"UnusedType: TypeAlias = str",
				"UsedType: TypeAlias = str",
			].join("\n"),
			"consumer.py": [
				"from source import FieldOwner, UsedClass, USED_CONSTANT, UsedType",
				"instance = UsedClass()",
				"owner = FieldOwner()",
				"value: UsedType = str(USED_CONSTANT)",
				"owner.used_field",
				"instance",
				"value",
			].join("\n"),
		};
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			files,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		/** Responsibilities: _unused symbol rule lookup_. **/
		const rule_ids_for = (file: string): string[] =>
			violations
				.filter((violation) => violation.file() === file)
				.map((violation) => violation.rule_id())
				.filter((rule_id) =>
					["unused-class", "unused-constant", "unused-module-variable", "unused-public-field", "unused-type"].includes(
						rule_id,
					),
				)
				.sort();
		const diagnostics = violations
			.filter((violation) =>
				[
					"unused-class",
					"unused-constant",
					"unused-module-variable",
					"unused-public-field",
					"unused-type",
					"unused-callable",
				].includes(violation.rule_id()),
			)
			.map((violation) => `${violation.rule_id()}:${violation.file()}:${violation.line()}:${violation.message()}`)
			.sort();
		const expected_rule_ids = [
			"unused-class",
			"unused-constant",
			"unused-module-variable",
			"unused-public-field",
			"unused-type",
		];
		const diagnostics_by_position = Object.fromEntries(diagnostics.map((diagnostic, index) => [String(index), diagnostic]));
		expect({
			typescript_rule_ids: rule_ids_for("source.ts"),
			python_rule_ids: rule_ids_for("source.py"),
			diagnostic_count: diagnostics.length,
			diagnostics_by_position,
			has_violations: violations.length > 0,
		}).toEqual({
			typescript_rule_ids: expected_rule_ids,
			python_rule_ids: expected_rule_ids,
			diagnostic_count: 11,
			diagnostics_by_position: {
				"0": 'unused-callable:source.py:11:method "FieldOwner.read" has insufficient production usage (found 0 other production files; candidate for removal/refactor)',
				"1": 'unused-class:source.py:2:class "UnusedClass" has no production usage',
				"2": 'unused-class:source.ts:1:class "UnusedClass" has no production usage',
				"3": 'unused-constant:source.py:13:module constant "UNUSED_CONSTANT" has no production usage',
				"4": 'unused-constant:source.ts:7:module constant "UNUSED_CONSTANT" has no production usage',
				"5": 'unused-module-variable:source.py:15:module variable "unused_state" has no production usage',
				"6": 'unused-module-variable:source.ts:9:module variable "unused_state" has no production usage',
				"7": 'unused-public-field:source.py:7:public field "unused_field" has no production usage',
				"8": 'unused-public-field:source.ts:5:public field "unused_field" has no production usage',
				"9": 'unused-type:source.py:16:type declaration "UnusedType" has no production usage',
				"10": 'unused-type:source.ts:10:type declaration "UnusedType" has no production usage',
			},
			has_violations: true,
		});
	});

	test("resolves TypeScript type usage through named and cyclic star re-exports", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new InMemoryFileIO(), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{
				"src/types/shape.ts": [
					"export type Shape = { value: string };",
					"export type UnusedShape = { other: number };",
				].join("\n"),
				"src/types/model.ts": 'export type { Shape as PublicShape } from "./shape";',
				"src/types/index.ts": ['export * from "./model";', 'export * from "./cycle";'].join("\n"),
				"src/types/cycle.ts": 'export * from "./index";',
				"src/consumer.ts": [
					'import type { PublicShape } from "./types";',
					'const value: PublicShape = { value: "ready" };',
					"value;",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations
				.filter((violation) => violation.rule_id() === "unused-type")
				.map((violation) => `${violation.file()}:${violation.message()}`),
		).toEqual(['src/types/shape.ts:type declaration "UnusedShape" has no production usage']);
	});

	test("treats Python __all__ as the module export declaration", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{ "source.py": "__all__ = ['PublicContract']" },
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "unused-module-variable")).toEqual([]);
	});

	test("does not count Python __all__ names as production API usage", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{
				"source.py": ["class PublicService:", "    def run(self) -> int:", "        return 1"].join("\n"),
				"package/__init__.py": ["from source import PublicService", '__all__ = ["PublicService"]'].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.filter((item) => item.rule_id() === "unused-class").map((item) => `${item.file()}:${item.message()}`),
		).toEqual(['source.py:class "PublicService" has no production usage']);
	});

	test("propagates real usage through a Python __all__ re-export", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{
				"source.py": ["class PublicService:", "    def run(self) -> int:", "        return 1"].join("\n"),
				"package/__init__.py": ["from source import PublicService", '__all__ = ["PublicService"]'].join("\n"),
				"consumer.py": ["from package import *", "service = PublicService()", "service.run()"].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "unused-class")).toEqual([]);
	});

	test("resolves a used symbol through a cyclic Python re-export chain", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{
				"source.py": ["class PublicService:", "    def run(self) -> int:", "        return 1"].join("\n"),
				"first.py": [
					"from second import PublicService",
					"from source import PublicService",
					'__all__ = ["PublicService"]',
				].join("\n"),
				"second.py": ["from first import PublicService", '__all__ = ["PublicService"]'].join("\n"),
				"consumer.py": ["from first import PublicService", "PublicService()"].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "unused-class")).toEqual([]);
	});

	test("does not report Python __slots__ as an unused public field", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{
				"source.py": [
					"class SlotOwner:",
					"    __slots__ = ('value',)",
					"",
					"    def read(self) -> str:",
					"        return self.value",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((violation) => violation.rule_id() === "unused-public-field")).toEqual([]);
	});

	test("checks Python slot names as fields instead of checking __slots__ metadata", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{
				"source.py": [
					"class SlotOwner:",
					"    __slots__ = ('unused_value',)",
					"    def read(self) -> int:",
					"        return 1",
				].join("\n"),
				"consumer.py": ["from source import SlotOwner", "owner = SlotOwner()", "owner.read()"].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations
				.filter((violation) => ["python-explicit-field-type", "unused-public-field"].includes(violation.rule_id()))
				.map((violation) => `${violation.rule_id()}:${violation.file()}:${violation.line()}:${violation.message()}`)
				.sort(),
		).toEqual([
			'python-explicit-field-type:source.py:2:Python field "unused_value" is missing an explicit type',
			'unused-public-field:source.py:2:public field "unused_value" has no production usage',
		]);
	});

	test("resolves aliased slots and accepts annotated string slots", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{
				"source.py": [
					"MODULE_SLOT_NAMES: tuple[str, ...] = ('unused_module_value',)",
					"",
					"class ModuleAliasSlotOwner:",
					"    __slots__ = MODULE_SLOT_NAMES",
					"    def read(self) -> int:",
					"        return 1",
					"",
					"class AliasSlotOwner:",
					"    __slot_names: tuple[str, ...] = ('unused_value',)",
					"    __slots__ = __slot_names",
					"    def read(self) -> int:",
					"        return 1",
					"",
					"class StringSlotOwner:",
					"    __slots__ = 'used_value'",
					"    used_value: str",
					"    def __init__(self) -> None:",
					"        self.used_value = 'value'",
					"    def read(self) -> str:",
					"        return self.used_value",
					"",
					"class ListSlotOwner:",
					"    __slots__ = ['unused_list_value']",
					"    def read(self) -> int:",
					"        return 1",
					"",
					"class SetSlotOwner:",
					"    __slots__ = {'unused_set_value'}",
					"    def read(self) -> int:",
					"        return 1",
					"",
					"class MappingSlotOwner:",
					"    __slots__ = {'unused_mapping_value': 'description'}",
					"    def read(self) -> int:",
					"        return 1",
				].join("\n"),
				"consumer.py": [
					"from source import AliasSlotOwner, ListSlotOwner, MappingSlotOwner, ModuleAliasSlotOwner, SetSlotOwner, StringSlotOwner",
					"alias_owner = AliasSlotOwner()",
					"list_owner = ListSlotOwner()",
					"mapping_owner = MappingSlotOwner()",
					"module_alias_owner = ModuleAliasSlotOwner()",
					"set_owner = SetSlotOwner()",
					"string_owner = StringSlotOwner()",
					"alias_owner.read()",
					"list_owner.read()",
					"mapping_owner.read()",
					"module_alias_owner.read()",
					"set_owner.read()",
					"string_owner.read()",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const reported_fields = violations
			.filter((violation) => ["python-explicit-field-type", "unused-public-field"].includes(violation.rule_id()))
			.map((violation) => `${violation.rule_id()}:${violation.file()}:${violation.message()}`)
			.sort();
		expect(Object.fromEntries(reported_fields.map((field, index) => [String(index), field]))).toEqual({
			"0": 'python-explicit-field-type:source.py:Python field "unused_list_value" is missing an explicit type',
			"1": 'python-explicit-field-type:source.py:Python field "unused_mapping_value" is missing an explicit type',
			"2": 'python-explicit-field-type:source.py:Python field "unused_module_value" is missing an explicit type',
			"3": 'python-explicit-field-type:source.py:Python field "unused_set_value" is missing an explicit type',
			"4": 'python-explicit-field-type:source.py:Python field "unused_value" is missing an explicit type',
			"5": 'unused-public-field:source.py:public field "unused_list_value" has no production usage',
			"6": 'unused-public-field:source.py:public field "unused_mapping_value" has no production usage',
			"7": 'unused-public-field:source.py:public field "unused_module_value" has no production usage',
			"8": 'unused-public-field:source.py:public field "unused_set_value" has no production usage',
			"9": 'unused-public-field:source.py:public field "unused_value" has no production usage',
		});
	});

	test("does not report Python class variables that configure a base class", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{
				"source.py": [
					"class FrameworkBase:",
					"    pass",
					"class Handler(FrameworkBase):",
					"    version_name: str = 'Proxy/1.0'",
					"class LocalOwner:",
					"    unused_value: str = 'unused'",
					"    def read(self) -> int:",
					"        return 1",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations
				.filter((violation) => violation.rule_id() === "unused-public-field")
				.map((violation) => `${violation.file()}:${violation.message()}`),
		).toEqual(['source.py:public field "unused_value" has no production usage']);
	});
});
