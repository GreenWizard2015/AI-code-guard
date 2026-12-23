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

describe("coding-lint local type property resolution", () => {
	test("reports required-field undefined comparisons in direct and parenthesized forms", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: process.cwd(),
		});
		const violations = test_fixture.with_lint_request(
			configuration,
			{
				"required-parts.ts": [
					"type PathParts = { first_segment: string; last_segment: string };",
					"function has_missing_part(parts: PathParts): boolean {",
					"  return parts.first_segment === undefined || parts.last_segment === undefined;",
					"}",
				].join("\n"),
				"parenthesized-property.ts": [
					"type Parsed = { attribute_accesses: string[] };",
					"function has_attributes(parsed: Parsed): boolean {",
					"\treturn (parsed.attribute_accesses) === undefined;",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const undefined_checks = violations.filter((item) => item.rule_id() === "unnecessary-undefined-check");
		const locations = undefined_checks.map((item) => `${item.file()}:${item.line()}`).sort();
		const required_part_count = locations.filter((location) => location === "required-parts.ts:3").length;

		expect({
			check_count: locations.length,
			required_part_count,
			first: locations[0],
			second: locations[1],
			third: locations[2],
		}).toEqual({
			check_count: 3,
			required_part_count: 2,
			first: "parenthesized-property.ts:3",
			second: "required-parts.ts:3",
			third: "required-parts.ts:3",
		});
	});

	test("resolves local aliases and keeps same-named fields scoped", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"local-property-alias.ts": [
					"function candidate(): boolean {",
					"\ttype CandidateParsed = { value: string };",
					'\tconst candidate_parsed: CandidateParsed = { value: "" };',
					"\treturn candidate_parsed.value === undefined;",
					"}",
				].join("\n"),
				"local-property-interface.ts": [
					"function candidate(): boolean {",
					"\tinterface CandidateParsed { value: string; }",
					'\tconst candidate_parsed: CandidateParsed = { value: "" };',
					"\treturn candidate_parsed.value === undefined;",
					"}",
				].join("\n"),
				"object-alias.ts": [
					"interface Model { id: string; }",
					'const model: Model = { id: "" };',
					"const alias = model;",
					"const invalid = alias.id === undefined;",
				].join("\n"),
				"scoped-property-types.ts": [
					"type OptionalModel = { value?: string };",
					"type RequiredModel = { value: string };",
					"function optional(model: OptionalModel): boolean {",
					"\treturn model.value === undefined;",
					"}",
					"function required(model: RequiredModel): boolean {",
					"\treturn model.value === undefined;",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const undefined_checks = violations.filter((item) => item.rule_id() === "unnecessary-undefined-check");
		const locations = undefined_checks.map((item) => `${item.file()}:${item.line()}`).sort();

		expect({
			check_count: locations.length,
			first: locations[0],
			second: locations[1],
			third: locations[2],
			fourth: locations[3],
		}).toEqual({
			check_count: 4,
			first: "local-property-alias.ts:4",
			second: "local-property-interface.ts:4",
			third: "object-alias.ts:4",
			fourth: "scoped-property-types.ts:7",
		});
	});

	test("resolves required fields through namespace, re-export, and compiler aliases", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"namespace-model.ts": "export interface NamespaceModel { id: string; }",
				"namespace-consumer.ts": [
					"import * as Domain from './namespace-model';",
					'const model: Domain.NamespaceModel = { id: "" };',
					"const invalid = model.id === undefined;",
				].join("\n"),
				"star-model.ts": "export interface StarModel { id: string; }",
				"star-barrel.ts": "export * from './star-model';",
				"star-consumer.ts": [
					"import { StarModel } from './star-barrel';",
					'const model: StarModel = { id: "" };',
					"const invalid = model.id === undefined;",
				].join("\n"),
				"tsconfig.json": JSON.stringify({
					compilerOptions: { baseUrl: ".", paths: { "@domain/*": ["src/domain/*"] } },
				}),
				"src/domain/compiler-model.ts": "export interface CompilerModel { id: string; }",
				"compiler-consumer.ts": [
					"import { CompilerModel } from '@domain/compiler-model';",
					'const model: CompilerModel = { id: "" };',
					"const invalid = model.id === undefined;",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const undefined_checks = violations.filter((item) => item.rule_id() === "unnecessary-undefined-check");
		expect({
			count: undefined_checks.length,
			namespace: undefined_checks
				.filter((item) => item.file().endsWith("namespace-consumer.ts"))
				.map((item) => item.line()),
			star: undefined_checks.filter((item) => item.file().endsWith("star-consumer.ts")).map((item) => item.line()),
			compiler_alias: undefined_checks
				.filter((item) => item.file().endsWith("compiler-consumer.ts"))
				.map((item) => item.line()),
		}).toEqual({ count: 3, namespace: [3], star: [3], compiler_alias: [3] });
	});
});
