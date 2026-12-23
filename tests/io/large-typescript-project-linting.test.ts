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

describe("large TypeScript project linting", () => {
	test("keeps diagnostics without running a parse-only worker pass", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const files = Object.fromEntries(
			Array.from({ length: 799 }, (_, index) => [`source-${index}.ts`, `export const value_${index} = ${index};`]),
		);
		const assertion_file_name = "assertion.ts";
		files[assertion_file_name] = "const value = input as string;";
		const result = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			files,
			(configuration, options, mode) => {
				const report = configuration.lint_report(options, mode);
				const worker_pool_timing = options.stage_timer
					.durations()
					.some((duration) => duration.name === "file-analysis.typescript.worker-pool");
				return { violations: report.report.violations, worker_pool_timing };
			},
		);
		const violations = result.violations;
		const type_assertions = violations.filter((violation) => violation.rule_id() === "typescript-type-assertion");
		const directory_findings = violations.filter(
			(violation) => violation.file().length === 0 && violation.rule_id() === "directory-max-size",
		);
		expect({
			type_assertions: type_assertions.map((violation) => `${violation.file()}:${violation.line()}`),
			directory_finding_count: directory_findings.length,
			worker_pool_timing: result.worker_pool_timing,
		}).toEqual({
			type_assertions: ["assertion.ts:1"],
			directory_finding_count: 1,
			worker_pool_timing: false,
		});
	});

	test("collects module placement imports across large projects", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const service_path = "a/c/service.ts";
		const view_path = "a/view.ts";
		const filler_files = Array.from(
			{ length: 799 },
			(_, index) => [`a/c/fillers/filler-${index}.ts`, "export {};\n"] as const,
		);
		const files = Object.fromEntries([
			["a/c/b/parser.ts", "export class Parser {}\n"] as const,
			...filler_files,
			[service_path, 'import { Parser } from "./b/parser";\nnew Parser();\n'] as const,
			[view_path, 'import { Parser } from "./c/b/parser";\nnew Parser();\n'] as const,
		]);
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			files,
			(configuration, options, mode) => configuration.lint_report(options, mode).report.violations,
		);
		const placement_files = violations
			.filter((violation) => violation.rule_id() === "module-placement")
			.map((violation) => violation.file());

		expect(placement_files).toEqual(["a/c/b/parser.ts"]);
	});
});
