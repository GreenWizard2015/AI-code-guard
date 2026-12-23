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
import type { ViolationContract } from "src/reporting_protocols";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";
import { ARCHITECTURE_CASES, DIRECT_CASES, PROJECT_CASES } from "tests/language-parity/constants";

describe("coding lint language parity", () => {
	test("reports shared type and exception rules for both languages", () => {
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
		const cases = DIRECT_CASES.slice(0, 5);
		const files = Object.fromEntries(
			cases.flatMap((item, index) => [
				[`case-${index}.ts`, item.typescript],
				[`case-${index}.py`, item.python],
			]),
		);
		const violations = fixture.with_shared_lint_request(
			lint_configuration,
			files,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const results = cases.map((item, index) => {
			return [
				violations.some(
					(violation) => violation.rule_id() === item.rule_id && violation.file().endsWith(`case-${index}.ts`),
				),
				violations.some(
					(violation) => violation.rule_id() === item.rule_id && violation.file().endsWith(`case-${index}.py`),
				),
			];
		});
		expect(results).toEqual(cases.map(() => [true, true]));
	});

	test("keeps each language's file diagnostics independent in a mixed project", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const configuration = fixture.lint_configuration();
		const typescript_file = "empty-handler.ts";
		const python_file = "empty-handler.py";
		const typescript_source = "try { run(); } catch {}\n";
		const python_source = "try:\n    run()\nexcept Exception:\n    pass\n";
		/** Responsibilities: _source file diagnostic details_. **/
		const diagnostics = (violations: ReturnType<TestFixture["collect_fixture_violations"]>, file: string): string[] =>
			violations
				.filter((violation) => violation.file() === file)
				.map((violation) =>
					JSON.stringify([
						violation.rule_id(),
						violation.line(),
						violation.message(),
						violation.hint(),
						violation.scope_category(),
					]),
				)
				.sort();
		const typescript_only = diagnostics(
			fixture.with_lint_request(
				configuration,
				{ [typescript_file]: typescript_source },
				(production_configuration, options, mode) =>
					production_configuration.lint_report(options, mode).report.violations,
			),
			typescript_file,
		);
		const python_only = diagnostics(
			fixture.with_lint_request(
				configuration,
				{ [python_file]: python_source },
				(production_configuration, options, mode) =>
					production_configuration.lint_report(options, mode).report.violations,
			),
			python_file,
		);
		const mixed = fixture.with_lint_request(
			configuration,
			{ [typescript_file]: typescript_source, [python_file]: python_source },
			(production_configuration, options, mode) =>
				production_configuration.lint_report(options, mode).report.violations,
		);

		expect({
			typescript_diagnostics_match: typescript_only.join() === diagnostics(mixed, typescript_file).join(),
			python_diagnostics_match: python_only.join() === diagnostics(mixed, python_file).join(),
			typescript_has_findings: typescript_only.length > 0,
			python_has_findings: python_only.length > 0,
		}).toEqual({
			typescript_diagnostics_match: true,
			python_diagnostics_match: true,
			typescript_has_findings: true,
			python_has_findings: true,
		});
	});

	test("retains full-project diagnostics when TypeScript files are selected in partitions", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const configuration = fixture.lint_configuration();
		const files = {
			"src/service.ts": "export function service_only_in_tests(): void {}\n",
			"tests/service.test.ts": [
				'import { service_only_in_tests } from "../src/service";',
				"service_only_in_tests();",
			].join("\n"),
			"src/unused.ts": "export class UnusedClass {}\n",
			"source.py": "class UnusedClass:\n    pass\n",
			"tests/test_source.py": ["from source import UnusedClass", "instance = UnusedClass()"].join("\n"),
		};
		/** Responsibilities: _stable diagnostic identity_. **/
		const identities = (violations: ViolationContract[]): string[] =>
			violations
				.map((violation) =>
					JSON.stringify([
						violation.rule_id(),
						violation.file(),
						violation.line(),
						violation.message(),
						violation.hint(),
						violation.scope_category(),
					]),
				)
				.sort();
		const complete = fixture.with_lint_request(
			configuration,
			files,
			(production_configuration, options, mode) =>
				production_configuration.lint_report(options, mode).report.violations,
		);
		const first_partition = fixture.with_lint_request(
			configuration,
			files,
			(production_configuration, options, mode) =>
				production_configuration.lint_report(options, mode).report.violations,
			["src/service.ts", "src/unused.ts", "source.py"],
		);
		const second_partition = fixture.with_lint_request(
			configuration,
			files,
			(production_configuration, options, mode) =>
				production_configuration.lint_report(options, mode).report.violations,
			["tests/service.test.ts", "tests/test_source.py"],
		);
		const partitioned = [...first_partition, ...second_partition];

		expect(identities(partitioned)).toEqual(identities(complete));
		expect(
			first_partition.some(
				(violation) => violation.rule_id() === "test-only-usage" && violation.file() === "src/service.ts",
			),
		).toBe(true);
	});

	test("reports shared value and construction rules for both languages", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const lint_configuration = fixture.lint_configuration();
		const cases = DIRECT_CASES.slice(5);
		const files = Object.fromEntries(
			cases.flatMap((item, index) => [
				[`case-${index}.ts`, item.typescript],
				[`case-${index}.py`, item.python],
			]),
		);
		const violations = fixture.with_shared_lint_request(
			lint_configuration,
			files,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const results = cases.map((item, index) => {
			return [
				violations.some(
					(violation) => violation.rule_id() === item.rule_id && violation.file().endsWith(`case-${index}.ts`),
				),
				violations.some(
					(violation) => violation.rule_id() === item.rule_id && violation.file().endsWith(`case-${index}.py`),
				),
			];
		});
		expect(results).toEqual(cases.map(() => [true, true]));
	});

	test("reports shared ownership rules for both languages", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const lint_configuration = fixture.lint_configuration();
		const cases = ARCHITECTURE_CASES.slice(0, 7);
		const files = Object.fromEntries(
			cases.flatMap((item, index) => [
				[`case-${index}.ts`, item.typescript],
				[`case-${index}.py`, item.python],
			]),
		);
		const violations = fixture.with_shared_lint_request(
			lint_configuration,
			files,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const results = cases.map((item, index) => {
			return [
				violations.some(
					(violation) => violation.rule_id() === item.rule_id && violation.file().endsWith(`case-${index}.ts`),
				),
				violations.some(
					(violation) => violation.rule_id() === item.rule_id && violation.file().endsWith(`case-${index}.py`),
				),
			];
		});
		expect(results).toEqual(cases.map(() => [true, true]));
	});

	test("reports shared contract and architecture rules for both languages", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const lint_configuration = fixture.lint_configuration();
		const cases = ARCHITECTURE_CASES.slice(7);
		const files = Object.fromEntries(
			cases.flatMap((item, index) => [
				[`case-${index}.ts`, item.typescript],
				[`case-${index}.py`, item.python],
			]),
		);
		const violations = fixture.with_shared_lint_request(
			lint_configuration,
			files,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const results = cases.map((item, index) => {
			return [
				violations.some(
					(violation) => violation.rule_id() === item.rule_id && violation.file().endsWith(`case-${index}.ts`),
				),
				violations.some(
					(violation) => violation.rule_id() === item.rule_id && violation.file().endsWith(`case-${index}.py`),
				),
			];
		});
		expect(results).toEqual(cases.map(() => [true, true]));
	});

	test("reports shared import rules for both languages", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const lint_configuration = fixture.lint_configuration();
		const cases = PROJECT_CASES.slice(0, 4);
		const results = cases.map((item) => {
			const typescript_files = Object.fromEntries(item.typescript);
			const python_files = Object.fromEntries(item.python);
			const violations = fixture.with_shared_lint_request(
				lint_configuration,
				{ ...typescript_files, ...python_files },
				(production_lint_configuration, options, mode) =>
					production_lint_configuration.lint_report(options, mode).report.violations,
			);
			return [
				violations.some((violation) => violation.rule_id() === item.rule_id && violation.file().endsWith(".ts")),
				violations.some((violation) => violation.rule_id() === item.rule_id && violation.file().endsWith(".py")),
			];
		});
		expect(results).toEqual(cases.map(() => [true, true]));
	});

	test("reports shared placement and ownership metrics for both languages", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const lint_configuration = fixture.lint_configuration();
		const cases = PROJECT_CASES.slice(4);
		const results = cases.map((item) => {
			const typescript_files = Object.fromEntries(item.typescript);
			const python_files = Object.fromEntries(item.python);
			const violations = fixture.with_shared_lint_request(
				lint_configuration,
				{ ...typescript_files, ...python_files },
				(production_lint_configuration, options, mode) =>
					production_lint_configuration.lint_report(options, mode).report.violations,
			);
			return [
				violations.some((violation) => violation.rule_id() === item.rule_id && violation.file().endsWith(".ts")),
				violations.some((violation) => violation.rule_id() === item.rule_id && violation.file().endsWith(".py")),
			];
		});
		expect(results).toEqual(cases.map(() => [true, true]));
	});
});
