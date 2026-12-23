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
import { ModulePlacementAnalyzer } from "src/rules/architecture/module_placement_analyzer";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("TypeScript module placement project scope", () => {
	test("collects importers outside a worker's assigned files", () => {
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
		const direct_placement_files = fixture._project_source.with_in_memory_project(
			files,
			({ root, context, files: project_files, source_texts }) => {
				const options = fixture._project_source.project_source_analysis_options(
					{ root, paths: [...project_files], source_texts },
					context,
					new Set<string>(),
				);
				const analyzer = new ModulePlacementAnalyzer(options);
				return analyzer
					.collect_language_violations(analyzer.collect_importers(), "typescript")
					.map((violation) => violation.file());
			},
			new Map(),
		);

		expect(direct_placement_files).toEqual(["a/c/b/parser.ts"]);
	});

	test("reports placement through the integrated worker analysis", () => {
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
