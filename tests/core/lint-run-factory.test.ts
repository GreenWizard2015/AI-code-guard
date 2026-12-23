import { resolve } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { LintReportMode } from "src/lint_execution_types";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PROJECT_ROOT } from "tests/core/constants";
import { InMemoryLintProject } from "tests/core/lint-run-configuration-project";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";

describe("in-memory lint run configuration", () => {
	test("excludes ignored files from selected lint targets", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"kept.ts": "export const kept = 1;\n",
				"ignored/ignored.ts": "export const ignored = 1;\n",
			},
			new InMemoryFileIO(),
			project_context_adapters_1,
		);
		project.initialize_sources();
		const configuration = new LintRunConfiguration({
			source_io: project._source_io,
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const files = configuration.input_files(project.root, ["ignored"]).files;
		configuration.close_worker_session();
		expect(files).toHaveLength(1);
		expect(files[0]).toMatch(/\/kept\.ts$/u);
	});

	test("keeps ignored production files in project context", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"kept.ts": "export const kept = 1;\n",
				"ignored/ignored.ts": "export const ignored = 1;\n",
			},
			new InMemoryFileIO(),
			project_context_adapters_1,
		);
		project.initialize_sources();
		const configuration = new LintRunConfiguration({
			source_io: project._source_io,
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const execution = configuration.lint_report(
			project.options(configuration, ["ignored"]),
			LintReportMode.IN_MEMORY_PROJECT,
		);
		const files = execution.context.files().map((file) => file.absolute_path);
		configuration.close_worker_session();
		expect(files.sort()).toEqual([resolve(project.root, "ignored/ignored.ts"), resolve(project.root, "kept.ts")]);
	});

	test("classifies ignored imports as production targets for tests", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{
				"external/service.ts": "export class Service {}\n",
				"tests/external/service.test.ts": [
					'import { Service } from "external/service";',
					"test('uses the service', () => {",
					"  const service = new Service();",
					"  expect(service).toBeInstanceOf(Service);",
					"});",
				].join("\n"),
			},
			new InMemoryFileIO(),
			project_context_adapters_1,
		);
		project.initialize_sources();
		const configuration = new LintRunConfiguration({
			source_io: project._source_io,
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const options = project.options(configuration, ["external"]);
		const execution = configuration.lint_report(options, LintReportMode.IN_MEMORY_PROJECT);
		const external_file = resolve(project.root, "external/service.ts");
		const source = execution.context.source_record(external_file);
		const test_target_problem = execution.report.violations.some(
			(item) => item.file() === "tests/external/service.test.ts" && item.rule_id() === "test-targets",
		);
		const result = {
			selected_for_lint: options.inputs.files.includes(external_file),
			included_in_project: options.inputs.project_files.includes(external_file),
			marked_ignored: options.inputs.ignored_files.includes(external_file),
			classified_as_product: source.file_name.product(),
			resolves_as_test_target: !test_target_problem,
		};
		configuration.close_worker_session();

		expect(result).toEqual({
			selected_for_lint: false,
			included_in_project: true,
			marked_ignored: true,
			classified_as_product: true,
			resolves_as_test_target: true,
		});
	});

	test("repeats in-memory analysis with stable file diagnostics", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const project = new InMemoryLintProject(
			{ "functions.ts": "type Value = string;\n" },
			new InMemoryFileIO(),
			project_context_adapters_1,
		);
		project.initialize_sources();
		const configuration = new LintRunConfiguration({
			source_io: project._source_io,
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const first = configuration
			.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT)
			.report.violations.filter((item) => item.file() === "functions.ts");
		const second = configuration
			.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT)
			.report.violations.filter((item) => item.file() === "functions.ts");
		configuration.close_worker_session();
		/** Responsibilities: _lint diagnostic detail projection_. **/
		const diagnostic_details = (
			items: typeof first,
		): {
			file: string;
			line: number;
			message: string;
			hint: string;
			rule_id: string;
			scope_category: "file" | "folder" | "project";
		}[] =>
			items.map((item) => ({
				file: item.file(),
				line: item.line(),
				message: item.message(),
				hint: item.hint(),
				rule_id: item.rule_id(),
				scope_category: item.scope_category(),
			}));
		expect(diagnostic_details(second)).toEqual(diagnostic_details(first));
		expect(second.length).toBeGreaterThan(0);
	});
});
