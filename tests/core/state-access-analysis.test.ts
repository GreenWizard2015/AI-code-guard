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

describe("TypeScript state access analysis", () => {
	test("analyzes constructor, field, undefined, and array access cases", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const files = {
			"constructor-if.ts": [
				"class Consumer {",
				"  private readonly value: string;",
				"  constructor(value: string) {",
				"    if (!value) {",
				'      throw new Error("value required");',
				"    }",
				"    this.value = value;",
				"  }",
				"}",
			].join("\n"),
			"mutable-alias.ts": [
				"class Service {",
				"  value = 0;",
				"  update() {",
				"    const first = this;",
				"    const second = first;",
				"    second.value = 1;",
				"    let third: Service;",
				"    third = second;",
				"    third.value = 2;",
				"  }",
				"}",
			].join("\n"),
			"required-field-check.ts": [
				"type Parsed = { attribute_accesses: string[] };",
				"function has_attributes(parsed: Parsed): boolean {",
				"  return parsed['attribute_accesses'] === undefined;",
				"}",
				"function has_optional_attributes(parsed: Parsed): boolean {",
				'  return parsed?.[ ("attribute_accesses") ].length > 0;',
				"}",
			].join("\n"),
			"array-alias.ts": [
				"type Service = { value: string };",
				"function find_service(): Service[] { return []; }",
				"const services = find_service();",
				"const array_service = services[0];",
				"function find_wrapped_service(): Service[] { return ([]); }",
				"const wrapped_service = find_wrapped_service()[0];",
				"const parenthesized_service = (find_service())[0];",
				"const [aliased_find_service] = [find_service];",
				"const destructured_service = aliased_find_service()[0];",
			].join("\n"),
			"nested-array.ts": [
				'function make_items(): string[] { return ["item"]; }',
				"function read_nested(): string {",
				'\tconst make_nested = (): string[] => ["item"];',
				"\treturn make_nested().at(0);",
				"}",
				"const control = make_items().at(0);",
			].join("\n"),
			"bound-callback.ts": [
				"const callback = service.run.bind(service);",
				"const wrapped_callback = (service.run.bind)(service);",
				"const asserted_callback = (service.run.bind as typeof service.run.bind)(service);",
				"const bound_callback = service.run.bind;",
				"bound_callback(service);",
				'const method_name = "bind";',
				"service.run[method_name](service);",
			].join("\n"),
			"private.ts": [
				"class Sample {",
				"  private secret() {}",
				"  inside() { this.secret(); }",
				"}",
				"const sample = new Sample();",
				"sample.secret();",
			].join("\n"),
			"private-alias.ts": [
				"class Sample {",
				"  private secret = 1;",
				"}",
				"const sample = new Sample();",
				"const alias = sample;",
				"alias.secret;",
				'alias["secret"];',
			].join("\n"),
			"private-element-access.ts": [
				"class Sample {",
				"  private secret() {}",
				'  inside() { this["secret"](); }',
				"}",
				"const sample = new Sample();",
				"sample.secret();",
				'sample["secret"]();',
				"sample[`secret`]();",
				'sample[("secret")]();',
			].join("\n"),
		};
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
			Object.fromEntries(
				Object.entries(files).filter(([file]) =>
					[
						"constructor-if.ts",
						"mutable-alias.ts",
						"required-field-check.ts",
						"array-alias.ts",
						"nested-array.ts",
					].includes(file),
				),
			),
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const field_mutations = new Map<string, boolean>();
		const array_access = new Map<string, boolean>();
		for (const violation of violations) {
			const location = `${violation.file()}:${violation.line()}`;
			if (violation.rule_id() === "object-field-write") {
				field_mutations.set(location, true);
			}
			if (violation.rule_id() === "single-item-array-state") {
				array_access.set(location, true);
			}
		}
		expect({
			constructor_work: violations
				.filter((item) => item.message() === "keep constructors limited to setup and validation")
				.map((item) => `${item.file()}:${item.line()}`)
				.sort(),
			field_mutations: Object.fromEntries(field_mutations),
			undefined_checks: violations
				.filter((item) => item.rule_id() === "unnecessary-undefined-check")
				.map((item) => `${item.file()}:${item.line()}`)
				.sort(),
			array_access: Object.fromEntries(array_access),
		}).toEqual({
			constructor_work: [],
			field_mutations: {
				"constructor-if.ts:7": true,
				"mutable-alias.ts:6": true,
				"mutable-alias.ts:9": true,
			},
			undefined_checks: ["required-field-check.ts:3", "required-field-check.ts:6"],
			array_access: {
				"array-alias.ts:4": true,
				"array-alias.ts:6": true,
				"array-alias.ts:7": true,
				"array-alias.ts:8": true,
				"array-alias.ts:9": true,
				"nested-array.ts:4": true,
				"nested-array.ts:6": true,
			},
		});
	});

	test("reports bound callback calls", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		/** Responsibilities: _bound callback diagnostic behavior_. **/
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
				"bound-callback.ts": [
					"const callback = service.run.bind(service);",
					"const wrapped_callback = (service.run.bind)(service);",
					"const asserted_callback = (service.run.bind as typeof service.run.bind)(service);",
					"const bound_callback = service.run.bind;",
					"bound_callback(service);",
					'const method_name = "bind";',
					"service.run[method_name](service);",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const locations = violations
			.filter((item) => item.message() === "avoid .bind calls")
			.map((item) => `${item.file()}:${item.line()}`);
		const location_flags = new Map<string, boolean>();
		for (const location of locations) {
			location_flags.set(location, true);
		}
		expect({
			count: locations.length,
			locations: Object.fromEntries(location_flags),
		}).toEqual({
			count: 5,
			locations: {
				"bound-callback.ts:1": true,
				"bound-callback.ts:2": true,
				"bound-callback.ts:3": true,
				"bound-callback.ts:5": true,
				"bound-callback.ts:7": true,
			},
		});
	});

	test("reports private member access outside classes", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		/** Responsibilities: _private member access diagnostic behavior_. **/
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
				"private.ts": [
					"class Sample {",
					"  private secret() {}",
					"  inside() { this.secret(); }",
					"}",
					"const sample = new Sample();",
					"sample.secret();",
				].join("\n"),
				"private-alias.ts": [
					"class Sample {",
					"  private secret = 1;",
					"}",
					"const sample = new Sample();",
					"const alias = sample;",
					"alias.secret;",
					'alias["secret"];',
				].join("\n"),
				"private-element-access.ts": [
					"class Sample {",
					"  private secret() {}",
					'  inside() { this["secret"](); }',
					"}",
					"const sample = new Sample();",
					"sample.secret();",
					'sample["secret"]();',
					"sample[`secret`]();",
					'sample[("secret")]();',
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const locations = violations
			.filter((item) => item.message() === "private class members must not be accessed from outside their class")
			.map((item) => `${item.file()}:${item.line()}`);
		const location_flags = new Map<string, boolean>();
		for (const location of locations) {
			location_flags.set(location, true);
		}
		expect({
			count: locations.length,
			locations: Object.fromEntries(location_flags),
		}).toEqual({
			count: 7,
			locations: {
				"private-alias.ts:6": true,
				"private-alias.ts:7": true,
				"private-element-access.ts:6": true,
				"private-element-access.ts:7": true,
				"private-element-access.ts:8": true,
				"private-element-access.ts:9": true,
				"private.ts:6": true,
			},
		});
	});
});
