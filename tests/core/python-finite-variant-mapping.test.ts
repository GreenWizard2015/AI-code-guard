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

describe("Python finite variant mapping", () => {
	test("reports a Python enum fallback that collapses unhandled source variants", () => {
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
			reporting_root: process.cwd(),
		});
		const violations = fixture.with_lint_request(
			lint_configuration,
			{
				"functions.py": [
					"from enum import Enum",
					"class Source(Enum): READY = 1; FAILED = 2; PENDING = 3",
					"class Target(Enum): AVAILABLE = 1; ERROR = 2; WAITING = 3",
					"def convert(value: Source) -> Target:",
					"    match value:",
					"        case Source.READY: return Target.AVAILABLE",
					"        case _: return Target.ERROR",
				].join("\n"),
			},

			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "finite-variant-mapping-is-incomplete")).toHaveLength(1);
	});

	test("accepts a Python mapping with an explicit case for every source variant", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"functions.py": [
					"from enum import Enum",
					"class Source(Enum): READY = 1; FAILED = 2; PENDING = 3",
					"class Target(Enum): AVAILABLE = 1; ERROR = 2; WAITING = 3",
					"def convert(value: Source) -> Target:",
					"    match value:",
					"        case Source.READY: return Target.AVAILABLE",
					"        case Source.FAILED: return Target.ERROR",
					"        case Source.PENDING: return Target.WAITING",
					'        case _: raise ValueError("unsupported")',
				].join("\n"),
			},

			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "finite-variant-mapping-is-incomplete")).toHaveLength(0);
	});

	test("accepts a Python fallback that preserves the original enum value", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"functions.py": [
					"from enum import Enum",
					"class Source(Enum): READY = 1; FAILED = 2; PENDING = 3",
					"def preserve(value: Source) -> Source:",
					"    match value:",
					"        case Source.READY: return Source.READY",
					"        case _: return value",
				].join("\n"),
			},

			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "finite-variant-mapping-is-incomplete")).toHaveLength(0);
	});

	test("accepts a Python fallback that rejects unmapped enum values", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"functions.py": [
					"from enum import Enum",
					"class Source(Enum): READY = 1; FAILED = 2; PENDING = 3",
					"class Target(Enum): AVAILABLE = 1; ERROR = 2; WAITING = 3",
					"def convert(value: Source) -> Target:",
					"    match value:",
					"        case Source.READY: return Target.AVAILABLE",
					'        case _: raise ValueError("unsupported")',
				].join("\n"),
			},

			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "finite-variant-mapping-is-incomplete")).toHaveLength(0);
	});

	test("resolves enum bases through a qualified module import", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"functions.py": [
					"import enum as enum_module",
					"class Source(enum_module.Enum): READY = 1; FAILED = 2",
					"class Target(enum_module.Enum): AVAILABLE = 1; ERROR = 2",
					"def convert(value: Source) -> Target:",
					"    match value:",
					"        case Source.READY: return Target.AVAILABLE",
					"        case _: return Target.ERROR",
				].join("\n"),
			},

			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "finite-variant-mapping-is-incomplete")).toHaveLength(1);
	});

	test("does not infer finite variants from a class name ending in Enum", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"functions.py": [
					"class ResourceEnum:",
					"    READY = 1",
					"    FAILED = 2",
					"class ResultEnum:",
					"    AVAILABLE = 1",
					"    ERROR = 2",
					"def convert(value: ResourceEnum) -> ResultEnum:",
					"    match value:",
					"        case ResourceEnum.READY: return ResultEnum.AVAILABLE",
					"        case _: return ResultEnum.ERROR",
				].join("\n"),
			},

			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "finite-variant-mapping-is-incomplete")).toHaveLength(0);
	});

	test("resolves aliased Python enum imports without accepting lookalike bases", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const aliased_enum_violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"functions.py": [
					"from enum import Enum as VariantBase",
					"class Source(VariantBase): READY = 1; FAILED = 2",
					"class Target(VariantBase): AVAILABLE = 1; ERROR = 2",
					"def convert(value: Source) -> Target:",
					"    match value:",
					"        case Source.READY: return Target.AVAILABLE",
					"        case _: return Target.ERROR",
				].join("\n"),
			},

			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const lookalike_violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"functions.py": [
					"class Source(Enum): READY = 1; FAILED = 2",
					"class Target(Enum): AVAILABLE = 1; ERROR = 2",
					"def convert(value: Source) -> Target:",
					"    match value:",
					"        case Source.READY: return Target.AVAILABLE",
					"        case _: return Target.ERROR",
				].join("\n"),
			},

			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect({
			aliased_enum: aliased_enum_violations.filter((item) => item.rule_id() === "finite-variant-mapping-is-incomplete")
				.length,
			lookalike_base: lookalike_violations.filter((item) => item.rule_id() === "finite-variant-mapping-is-incomplete")
				.length,
		}).toEqual({ aliased_enum: 1, lookalike_base: 0 });
	});
});
