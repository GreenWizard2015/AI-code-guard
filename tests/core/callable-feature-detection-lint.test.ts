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

describe("callable feature detection", () => {
	test("ignores a for statement without a condition", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const execution = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(adapter_fixture_1.adapters().typescript_ast_adapters.typescript),
				project_context_adapters: adapter_fixture_1.adapters(),
				reporting_root: PROJECT_ROOT,
			}),
			{ "conditionless-for.ts": "for (;;) { break; }" },
			(production_lint_configuration, options, mode) => production_lint_configuration.lint_report(options, mode),
		);

		expect(execution.report.violations.filter((item) => item.rule_id() === "callable-feature-detection")).toHaveLength(
			0,
		);
	});

	test("reports callable checks through aliases, computed members, and static values", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const execution = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(adapter_fixture_1.adapters().typescript_ast_adapters.typescript),
				project_context_adapters: adapter_fixture_1.adapters(),
				reporting_root: PROJECT_ROOT,
			}),
			{
				"property-alias.ts": [
					"const service_run = service.run;",
					"const service_run_alias = service_run;",
					'if (typeof service.run === "function") { return; }',
					'if (typeof service_run_alias === "function") { return; }',
				].join("\n"),
				"computed-member.ts": [
					"const member_name = 'run';",
					"if (typeof service['run'] === 'function') { return; }",
					"if (typeof service[member_name] === 'function') { return; }",
					"if (typeof (service.run) === 'function') { return; }",
					"const function_type = 'function'; if (typeof service.run === function_type) { return; }",
				].join("\n"),
				"escaped-kind.ts": ['const kind = "funct\\u0069on";', "if (typeof service.run === kind) { return; }"].join(
					"\n",
				),
				"reassigned-values.ts": [
					"let items = ['first'];",
					"items = ['second'];",
					"items = ['third'];",
					'if (typeof service.run === "function") { return; }',
				].join("\n"),
			},
			(production_lint_configuration, options, mode) => production_lint_configuration.lint_report(options, mode),
		);
		const counts = new Map<string, number>();
		for (const violation of execution.report.violations.filter(
			(item) => item.rule_id() === "callable-feature-detection",
		)) {
			const file_name = violation.file().split("/").at(-1);
			let name = "";
			if (file_name !== undefined) {
				name = file_name;
			}
			let count = counts.get(name);
			if (count === undefined) {
				count = 0;
			}
			counts.set(name, count + 1);
		}

		expect(Object.fromEntries(counts)).toEqual({
			"property-alias.ts": 2,
			"computed-member.ts": 4,
			"escaped-kind.ts": 1,
			"reassigned-values.ts": 1,
		});
	});

	test("reports parenthesized, negated, wrapped, and destructured callable checks", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const execution = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(adapter_fixture_1.adapters().typescript_ast_adapters.typescript),
				project_context_adapters: adapter_fixture_1.adapters(),
				reporting_root: PROJECT_ROOT,
			}),
			{
				"parenthesized.ts": [
					'if (typeof service.run === "function") { return; }',
					'if ((typeof service.run === "function")) { return; }',
				].join("\n"),
				"negated.ts": [
					'if (typeof service.run === "function") { return; }',
					'if (!(typeof service.run === "function")) { return; }',
				].join("\n"),
				"boolean-wrapped.ts": [
					'if (typeof service.run === "function") { return; }',
					'if (Boolean(typeof service.run === "function")) { return; }',
				].join("\n"),
				"reversed.ts": ["const service_run = service.run;", 'if ("function" === typeof service_run) { return; }'].join(
					"\n",
				),
				"object-destructuring.ts": [
					"interface ServiceProtocol { run(): void; }",
					"declare const service: ServiceProtocol;",
					"const { run: service_run } = service;",
					'if (typeof service_run === "function") { return; }',
				].join("\n"),
				"array-destructuring.ts": [
					"const [service_run] = [service.run];",
					'if (typeof service_run === "function") { return; }',
				].join("\n"),
			},
			(production_lint_configuration, options, mode) => production_lint_configuration.lint_report(options, mode),
		);
		const counts = new Map<string, number>();
		for (const violation of execution.report.violations.filter(
			(item) => item.rule_id() === "callable-feature-detection",
		)) {
			const file_name = violation.file().split("/").at(-1);
			let name = "";
			if (file_name !== undefined) {
				name = file_name;
			}
			let count = counts.get(name);
			if (count === undefined) {
				count = 0;
			}
			counts.set(name, count + 1);
		}

		expect(Object.fromEntries(counts)).toEqual({
			"parenthesized.ts": 2,
			"negated.ts": 2,
			"boolean-wrapped.ts": 2,
			"reversed.ts": 1,
			"object-destructuring.ts": 1,
			"array-destructuring.ts": 1,
		});
	});

	test("does not certify ambiguous aliases, shadowed bindings, or primitive checks", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const execution = fixture.with_lint_request(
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
				"ambiguous.ts": [
					"const comma_kind = ('function', 'number');",
					"const conditional_kind = enabled ? 'function' : 'number';",
					"if (typeof service.run === comma_kind) { return; }",
					"if (typeof service.run === conditional_kind) { return; }",
				].join("\n"),
				"shadowed.ts": [
					"const kind = 'function';",
					"function check(): void {",
					"  const kind = 'number';",
					"  if (typeof service.run === kind) { return; }",
					"}",
				].join("\n"),
				"primitive.ts": 'const count = 1; if (typeof count === "number") { return; }',
			},
			(production_lint_configuration, options, mode) => production_lint_configuration.lint_report(options, mode),
		);

		expect(execution.report.violations.filter((item) => item.rule_id() === "callable-feature-detection")).toHaveLength(
			0,
		);
	});
});
