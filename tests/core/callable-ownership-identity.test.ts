import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import "src/linting/composition/composition_model";
import "src/analysis/callable_usage/callable_usage";
import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("callable ownership identity", () => {
	test("does not let test-only base declarations change production inheritance", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const adapters = project_context_adapters_1;
		const lint_configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(adapters.node_path_adapter),
			worker_url_paths: new WorkerUrlPaths(adapters.typescript_ast_adapters.typescript),
			project_context_adapters: adapters,
			reporting_root: process.cwd(),
		});
		const request = fixture.fixture_lint_request({
			"source.ts": ["export class ProductionService extends FrameworkBase {", "  run() { return 1; }", "}"].join("\n"),
			"tests/framework-base.ts": "export class FrameworkBase {}",
		});
		const violations = lint_configuration.lint_report(request.options, request.mode).report.violations;

		expect(violations.some((violation) => violation.message().includes('method "ProductionService.run"'))).toBe(false);
	});

	test("does not let unrelated production classes resolve a same-named base", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"source.ts": "export class ProductionService extends FrameworkBase { run() { return 1; } }",
				"unrelated.ts": "export class FrameworkBase { framework() { return 1; } }",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.some((violation) => violation.message().includes('method "ProductionService.run"'))).toBe(false);
	});

	test("resolves an imported aliased base without using a same-named unrelated class", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"base.ts": "export class FrameworkBase { framework() { return 1; } }",
				"source.ts":
					"import { FrameworkBase as Base } from './base'; export class ProductionService extends Base { run() { return 1; } }",
				"unrelated.ts": "export class FrameworkBase { unrelated() { return 1; } }",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.some((violation) => violation.message().includes('method "ProductionService.run"'))).toBe(true);
	});

	test("resolves method usage through a renamed re-export", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"implementation.ts": "export class Service { public execute(): number { return 1; } }",
				"facade.ts": "export { Service as PublicService } from './implementation';",
				"consumer.ts":
					"import { PublicService } from './facade'; const service = new PublicService(); service.execute();",
				"other.ts": "export class Service { public execute(): number { return 2; } }",
				"worker.mjs": "export class Worker { close() {} }",
				"worker.d.mts": "export declare class Worker { close(): void; }",
				"worker-consumer.ts": [
					"import { Worker } from './worker.mjs';",
					"export function stop(worker: Worker): void { worker.close(); }",
					"stop(new Worker());",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations
				.filter((violation) => violation.rule_id() === "unused-callable")
				.map((violation) => `${violation.file()}:${violation.line()}`),
		).toEqual(["other.ts:1"]);
	});

	test("resolves a property constructor through an imported alias", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"service.ts": "export class Service { public execute(): number { return 1; } }",
				"other.ts": "export class Service { public execute(): number { return 2; } }",
				"consumer.ts":
					"import { Service as Alias } from './service'; class Holder { service: Alias = new Alias(); } new Holder().service.execute();",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.filter((violation) => violation.rule_id() === "unused-callable").map((violation) => violation.file()),
		).toEqual(["other.ts"]);
	});

	test("keeps same-named properties tied to their declaring class", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"first.ts": "export class Service { public execute(): number { return 1; } }",
				"second.ts": "export class Service { public execute(): number { return 2; } }",
				"consumer.ts": [
					"import { Service as First } from './first';",
					"import { Service as Second } from './second';",
					"class HolderA { service = new First(); run(): number { return this.service.execute(); } }",
					"class HolderB { service = new Second(); }",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations
				.filter((violation) => violation.rule_id() === "unused-callable")
				.map((violation) => violation.file())
				.filter((file) => file === "first.ts" || file === "second.ts"),
		).toEqual(["second.ts"]);
	});

	test("does not let an ordinary method parameter overwrite a field owner", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"real.ts": "export class Real { public run(): number { return 1; } }",
				"other.ts": "export class Other { public run(): number { return 2; } }",
				"consumer.ts": [
					"import { Real } from './real';",
					"import { Other } from './other';",
					"class Client {",
					"  service = new Real();",
					"  execute(service: Other): number { return this.service.run(); }",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations
				.filter((violation) => violation.rule_id() === "unused-callable")
				.map((violation) => violation.file())
				.filter((file) => file === "real.ts" || file === "other.ts"),
		).toEqual(["other.ts"]);
	});

	test("keeps same-named imported class instances tied to their declaration file", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"first.ts": "export class Service { public execute(): number { return 1; } }",
				"second.ts": "export class Service { public execute(): number { return 2; } }",
				"consumer.ts":
					"import { Service as First } from './first'; import { Service as Second } from './second'; const used = new First(); used.execute();",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations
				.filter((violation) => violation.rule_id() === "unused-callable")
				.map((violation) => violation.file())
				.filter((file) => file === "first.ts" || file === "second.ts"),
		).toEqual(["second.ts"]);
	});

	test("updates an instance identity after a direct reassignment", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"first.ts": "export class Service { public execute(): number { return 1; } }",
				"second.ts": "export class Service { public execute(): number { return 2; } }",
				"consumer.ts": [
					"import { Service as First } from './first';",
					"import { Service as Second } from './second';",
					"let used = new First();",
					"used.execute();",
					"used = new Second();",
					"used.execute();",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations
				.filter((violation) => violation.rule_id() === "unused-callable")
				.map((violation) => violation.file())
				.filter((file) => file === "first.ts" || file === "second.ts"),
		).toEqual([]);
	});

	test("keeps wrapped constructors tied to their constructed class file", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"first.ts": "export class Service { public execute(): number { return 1; } }",
				"second.ts": "export class Service { public execute(): number { return 2; } }",
				"consumer.ts":
					"import { Service as First } from './first'; import { Service as Second } from './second'; const used: First = (new Second()); used.execute();",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations
				.filter((violation) => violation.rule_id() === "unused-callable")
				.map((violation) => violation.file())
				.filter((file) => file === "first.ts" || file === "second.ts"),
		).toEqual(["first.ts"]);
	});

	test("keeps imported method owners with duplicate names tied to their declaration files", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"first.ts": "export class Service { public execute(): number { return 1; } }",
				"second.ts": "export class Service { public execute(): number { return 2; } }",
				"consumer.ts": [
					"import { Service as FirstService } from './first';",
					"import { Service as SecondService } from './second';",
					"function run(service: FirstService): number { return service.execute(); }",
					"run(new FirstService());",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations
				.filter((violation) => violation.rule_id() === "unused-callable")
				.map((violation) => violation.file())
				.filter((file) => file === "first.ts" || file === "second.ts"),
		).toEqual(["second.ts"]);
	});
});
