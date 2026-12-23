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
import { PROJECT_ROOT } from "tests/core/constants";
import { NULLABLE_DOMAIN_FILES } from "tests/core/constants/callable_usage/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("coding-lint Python type rules", () => {
	test("rejects large unions and recommends Optional for nullable annotations", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const files = {
			"unions.py": [
				"from typing import Optional",
				"Alias = int | str | float | bytes",
				"def load(value: str | None) -> Alias:",
				"    return value",
				"def nested(value: list[int | str | float | bytes]):",
				"    return value",
			].join("\n"),
			"unions.ts": ["type Alias = string | number | boolean | null;"].join("\n"),
		};
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: test_fixture.file_io(),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			files,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const messages = violations.map((item) => item.message());
		expect(messages).toContain("avoid overly broad unions");
		expect(messages).toContain("use Optional[T] instead of T | None");
	});

	test("recommends specialized state classes for nullable domain types", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const files = {
			...NULLABLE_DOMAIN_FILES,
			"optional.ts": 'type Input = { readonly value?: string; };\nfunction load(input?: string): string { return ""; }',
			"nullish-fields.py": ["class NullableFields:", "    missing: None", "    impossible: Never"].join("\n"),
		};
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: test_fixture.file_io(),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			files,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const nullable_locations = violations
			.filter((item) => item.message() === "replace nullable types with specialized state classes")
			.map((item) => `${item.file()}:${item.line()}`)
			.sort((left, right) => left.localeCompare(right, "en", { numeric: true }));
		const expected_nullable_locations = [
			"nullable.py:6",
			"nullable.py:7",
			"nullable.py:8",
			"nullable.py:9",
			"nullable.py:11",
			"nullable.ts:3",
			"nullable.ts:4",
			"nullable.ts:5",
			"nullable.ts:6",
			"nullish-fields.py:2",
			"nullish-fields.py:3",
			"optional.ts:1",
			"optional.ts:2",
		];
		expect(nullable_locations).toEqual(expected_nullable_locations);
	});

	test("reports shared named parameters when each method uses them once", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const files = {
			"dispatcher.py": [
				"class JsonValue: pass",
				"",
				"class Dispatcher:",
				"    def register(self, body: JsonValue):",
				"        return body",
				"    def unregister(self, body: JsonValue):",
				"        return body",
				"    def result(self, body: JsonValue):",
				"        return body",
				"    def dispatch(self, body: JsonValue):",
				"        return body",
			].join("\n"),
		};
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: test_fixture.file_io(),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			files,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const messages = violations.map((item) => item.message());
		expect(
			messages.filter((message) => message.startsWith('multiple methods share parameter set "body:JsonValue"')),
		).toEqual(
			expect.arrayContaining([expect.stringContaining('multiple methods share parameter set "body:JsonValue"')]),
		);
	});

	test("rejects dynamic type factory construction", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const files = {
			"namedtuple.py": [
				"from collections import namedtuple",
				'request = namedtuple("Request", ["path"])',
				'response = collections.namedtuple("Response", ["body"])',
				"from typing import NamedTuple, TypedDict, NewType",
				'Response = NamedTuple("Response", [])',
				'Fields = TypedDict("Fields", {})',
				"Factory = TypedDict",
				'Assigned = Factory("Assigned", {})',
				'UserId = NewType("UserId", int)',
				"class Record(TypedDict):",
				"    value: str",
			].join("\n"),
			"indexed-type-factory.py": [
				"from typing import NamedTuple",
				"factory = tuple([NamedTuple])[0]",
				'record = factory("Record", [])',
			].join("\n"),
			"wrapped-type-factories.py": [
				'type("CandidateIf", (), {}) if enabled else None',
				'enabled and type("CandidateAnd", (), {})',
				'(lambda: type("CandidateLambda", (), {}))()',
				"def create():",
				'    yield type("CandidateYield", (), {})',
			].join("\n"),
			"simple-namespace.py": [
				"from types import SimpleNamespace as Namespace",
				"first = Namespace(value=1)",
				"import types as runtime_types",
				"second = runtime_types.SimpleNamespace(value=2)",
				"third = getattr(runtime_types, 'SimpleNamespace')(value=3)",
				"if SimpleNamespace:",
				"    pass",
				"setattr(runtime_types, 'SimpleNamespace', None)",
			].join("\n"),
		};
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: test_fixture.file_io(),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			files,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const dynamic_factory_locations = violations
			.filter(
				(item) =>
					item.message() ===
					"avoid SimpleNamespace and dynamic type factories (namedtuple, NamedTuple, TypedDict, NewType)",
			)
			.map((item) => `${item.file()}:${item.line()}`)
			.sort((left, right) => left.localeCompare(right, "en", { numeric: true }));
		const dynamic_class_locations = violations
			.filter((item) => item.message() === "avoid dynamic class construction with type(...)")
			.map((item) => `${item.file()}:${item.line()}`)
			.sort((left, right) => left.localeCompare(right, "en", { numeric: true }));
		const expected_dynamic_factory_locations = [
			"indexed-type-factory.py:3",
			"namedtuple.py:2",
			"namedtuple.py:3",
			"namedtuple.py:5",
			"namedtuple.py:6",
			"namedtuple.py:8",
			"namedtuple.py:9",
			"namedtuple.py:10",
			"simple-namespace.py:1",
			"simple-namespace.py:4",
			"simple-namespace.py:5",
			"simple-namespace.py:6",
			"simple-namespace.py:8",
		];
		const expected_dynamic_class_locations = [
			"wrapped-type-factories.py:1",
			"wrapped-type-factories.py:2",
			"wrapped-type-factories.py:3",
			"wrapped-type-factories.py:5",
		];
		expect({ dynamic_factory_locations, dynamic_class_locations }).toEqual({
			dynamic_factory_locations: expected_dynamic_factory_locations,
			dynamic_class_locations: expected_dynamic_class_locations,
		});
	});

	test("rejects Python typing casts and import aliases", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const files = {
			"type-cast.py": [
				"from typing import cast as assume_type",
				"from typing_extensions import cast as extension_cast",
				"import typing as typing_module",
				"first = assume_type(str, value)",
				"second = extension_cast(str, value)",
				"third = typing_module.cast(str, value)",
				"from typing import cast",
				"fourth = cast(str, value)",
				"runtime_conversion = int(value)",
				"import typing_extensions as extension_module",
				"sixth = extension_module.cast(str, value)",
			].join("\n"),
			"star-cast.py": ["from typing import *", "cast_value = cast(str, value)"].join("\n"),
		};
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: test_fixture.file_io(),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			files,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const expected_type_cast_locations = [
			"star-cast.py:2",
			"type-cast.py:11",
			"type-cast.py:4",
			"type-cast.py:5",
			"type-cast.py:6",
			"type-cast.py:8",
		];
		expect(
			violations
				.filter((item) => item.rule_id() === "python-type-cast")
				.map((item) => `${item.file()}:${item.line()}`)
				.sort(),
		).toEqual(expected_type_cast_locations);
	});

	test("resolves Python aliased bases by declaration file", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const files = {
			"base.py": "class Base:\n    pass\n",
			"child.py": ["from base import Base as RenamedBase", "class Child(RenamedBase):", "    pass"].join("\n"),
			"unrelated.py": "class RenamedBase:\n    pass\n",
		};
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: test_fixture.file_io(),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			files,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.map((item) => ({ file: item.file(), rule_id: item.rule_id() }))).toContainEqual({
			file: "child.py",
			rule_id: "local-inheritance",
		});
	});

	test("resolves Python bases re-exported from a package facade", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const files = {
			"pkg/base.py": "class Base:\n    pass\n",
			"pkg/__init__.py": "from .base import Base\n",
			"child.py": ["from pkg import Base", "class Child(Base):", "    pass"].join("\n"),
		};
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: test_fixture.file_io(),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			files,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.map((item) => ({ file: item.file(), rule_id: item.rule_id() }))).toContainEqual({
			file: "child.py",
			rule_id: "local-inheritance",
		});
	});

	test("recognizes imported aliased Python protocols in class ownership", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const files = {
			"ports.py": [
				"from typing import Protocol",
				"class PortA(Protocol):",
				"    def a(self) -> None: ...",
				"class PortB(Protocol):",
				"    def b(self) -> None: ...",
				"class PortC(Protocol):",
				"    def c(self) -> None: ...",
				"class PortD(Protocol):",
				"    def d(self) -> None: ...",
			].join("\n"),
			"adapter.py": [
				"from ports import PortA as A, PortB as B, PortC as C, PortD as D",
				"class Adapter(A, B, C, D):",
				"    pass",
			].join("\n"),
		};
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: test_fixture.file_io(),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			files,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.map((item) => ({ file: item.file(), rule_id: item.rule_id() }))).toContainEqual({
			file: "adapter.py",
			rule_id: "class-interface-count",
		});
	});
});
