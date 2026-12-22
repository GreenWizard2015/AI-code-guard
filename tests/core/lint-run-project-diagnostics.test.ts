import { resolve } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { NODE_ENV_VARIABLE } from "src/core/constants";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { LintReportMode } from "src/lint_execution_types";
import { NodePathAdapter } from "src/node_path_adapter";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PROJECT_ROOT } from "tests/core/constants";
import { InMemoryLintProject } from "tests/core/lint-run-configuration-project";
import { LintRunProjectDiagnosticsFixture } from "tests/core/lint_run_project_diagnostics_fixture";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import type { ProjectDiagnostic } from "tests/core/types";

describe("in-memory lint project diagnostics", () => {
	test("reports each type declaration in the root TypeScript functions file", async () => {
		const fixture = new LintRunProjectDiagnosticsFixture(
			{
				"functions.ts": ["type Value = string;", "interface Port {}", "enum State { Ready }", "class Owner {}"].join(
					"\n",
				),
			},
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new ProjectContextAdapterAssembly(),
		);
		const previous_environment = process.env[NODE_ENV_VARIABLE];
		process.env[NODE_ENV_VARIABLE] = "production";
		let files: string[] = [];
		try {
			const execution = fixture.configuration().lint_report(fixture.options([]), LintReportMode.IN_MEMORY_PROJECT);
			files = execution.report.violations
				.filter((item) => item.rule_id() === "functions-file-type-declaration")
				.map((item) => item.file());
		} finally {
			await fixture.configuration().close_worker_session();
			if (previous_environment === undefined) {
				delete process.env[NODE_ENV_VARIABLE];
			} else {
				process.env[NODE_ENV_VARIABLE] = previous_environment;
			}
		}
		expect(files).toHaveLength(4);
		expect(files.every((file) => file === "functions.ts")).toBe(true);
	});

	test("collects TypeScript project directory diagnostics through the AST verifier once", async () => {
		const fixture = new LintRunProjectDiagnosticsFixture(
			{
				"src/service.ts": Array.from({ length: 20 }, (_, index) => `export const value_${index} = ${index};`).join(
					"\n",
				),
			},
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new ProjectContextAdapterAssembly(),
		);
		const previous_environment = process.env[NODE_ENV_VARIABLE];
		process.env[NODE_ENV_VARIABLE] = "production";
		let files: string[] = [];
		try {
			const execution = fixture.configuration().lint_report(fixture.options([]), LintReportMode.IN_MEMORY_PROJECT);
			files = execution.report.violations
				.filter((item) => item.rule_id() === "directory-min-size")
				.map((item) => item.file());
		} finally {
			await fixture.configuration().close_worker_session();
			if (previous_environment === undefined) {
				delete process.env[NODE_ENV_VARIABLE];
			} else {
				process.env[NODE_ENV_VARIABLE] = previous_environment;
			}
		}
		expect(files).toEqual(["src"]);
	});

	test("runs TypeScript file and directory diagnostics for empty source files", async () => {
		const fixture = new LintRunProjectDiagnosticsFixture(
			{ "src/empty.ts": "" },
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new ProjectContextAdapterAssembly(),
		);
		const previous_environment = process.env[NODE_ENV_VARIABLE];
		process.env[NODE_ENV_VARIABLE] = "production";
		let diagnostics: ProjectDiagnostic[] = [];
		try {
			const execution = fixture.configuration().lint_report(fixture.options([]), LintReportMode.IN_MEMORY_PROJECT);
			const violations = execution.report.violations.filter(
				(item) => item.rule_id() === "file-min-size" || item.rule_id() === "directory-min-size",
			);
			diagnostics = violations.map((item) => ({ file: item.file(), rule_id: item.rule_id() }));
		} finally {
			await fixture.configuration().close_worker_session();
			if (previous_environment === undefined) {
				delete process.env[NODE_ENV_VARIABLE];
			} else {
				process.env[NODE_ENV_VARIABLE] = previous_environment;
			}
		}
		expect(diagnostics).toEqual([
			{ file: "src/empty.ts", rule_id: "file-min-size" },
			{ file: "src", rule_id: "directory-min-size" },
		]);
	});

	test("recomputes directory diagnostics when the selected file set changes", async () => {
		const adapter_assembly = new ProjectContextAdapterAssembly();
		const project_context_adapters_1 = adapter_assembly.adapters();
		process.env[NODE_ENV_VARIABLE] = "production";
		const project = new InMemoryLintProject(
			{
				"src/first.ts": "export const first = 1;\n",
				"src/second.ts": "export const second = 2;\n",
			},
			new InMemoryFileIO(),
			project_context_adapters_1,
		);
		project.initialize_sources();
		const configuration = new LintRunConfiguration({
			source_io: project._source_io,
			file_io: project._file_io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const options = project.options(configuration);
		let directory_paths: string[][] = [];
		try {
			directory_paths = [
				configuration
					.lint_report(options, LintReportMode.PROJECT)
					.report.violations.filter((item) => item.rule_id() === "directory-min-size")
					.map((item) => item.file()),
				configuration
					.lint_report(
						{
							...options,
							inputs: { ...options.inputs, files: [resolve(project.root, "src/second.ts")] },
						},
						LintReportMode.PROJECT,
					)
					.report.violations.filter((item) => item.rule_id() === "directory-min-size")
					.map((item) => item.file()),
			];
			await configuration.close_worker_session();
		} finally {
			process.env[NODE_ENV_VARIABLE] = "test";
		}

		expect(directory_paths).toEqual([["src"], []]);
	});

	test("reports nested TypeScript test-file placement through the AST verifier once", async () => {
		const fixture = new LintRunProjectDiagnosticsFixture(
			{
				"src/tests/service.test.ts": "test('returns a value', () => { expect(1).toBe(1); });\n",
			},
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new ProjectContextAdapterAssembly(),
		);
		const previous_environment = process.env[NODE_ENV_VARIABLE];
		process.env[NODE_ENV_VARIABLE] = "production";
		let files: string[] = [];
		try {
			const execution = fixture.configuration().lint_report(fixture.options([]), LintReportMode.IN_MEMORY_PROJECT);
			files = execution.report.violations
				.filter((item) => item.rule_id() === "test-file-location")
				.map((item) => item.file());
		} finally {
			await fixture.configuration().close_worker_session();
			if (previous_environment === undefined) {
				delete process.env[NODE_ENV_VARIABLE];
			} else {
				process.env[NODE_ENV_VARIABLE] = previous_environment;
			}
		}
		expect(files).toEqual(["src/tests/service.test.ts"]);
	});

	test("resolves imported boolean aliases while building project callable metadata", () => {
		const adapter_assembly = new ProjectContextAdapterAssembly();
		const project_context_adapters_1 = adapter_assembly.adapters();
		const previous_environment = process.env[NODE_ENV_VARIABLE];
		process.env[NODE_ENV_VARIABLE] = "production";
		const project = new InMemoryLintProject(
			{
				"src/types.ts": "export type Enabled = boolean;\n",
				"src/service.ts": [
					'import { Enabled } from "./types";',
					"export class Service {",
					"    public run(enabled: Enabled): boolean {",
					"        return enabled;",
					"    }",
					"}",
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
		const execution = configuration.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT);
		configuration.close_worker_session();
		if (previous_environment === undefined) {
			delete process.env[NODE_ENV_VARIABLE];
		} else {
			process.env[NODE_ENV_VARIABLE] = previous_environment;
		}

		expect({
			type_source_linted: execution.report.files.some((file) => file.endsWith("src/types.ts")),
			service_source_linted: execution.report.files.some((file) => file.endsWith("src/service.ts")),
		}).toEqual({ type_source_linted: true, service_source_linted: true });
	});

	test("collects TypeScript missing-import and unused-file diagnostics through project AST verifiers", async () => {
		const fixture = new LintRunProjectDiagnosticsFixture(
			{
				"src/entry.ts": 'import { Missing } from "./missing";\nexport const entry = Missing;\n',
				"src/orphan.ts": "export const orphan = 1;\n",
			},
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new ProjectContextAdapterAssembly(),
		);
		const previous_environment = process.env[NODE_ENV_VARIABLE];
		process.env[NODE_ENV_VARIABLE] = "production";
		let diagnostics: ProjectDiagnostic[] = [];
		try {
			const execution = fixture
				.configuration()
				.lint_report(fixture.options(["src/entry.ts"]), LintReportMode.IN_MEMORY_PROJECT);
			const violations = execution.report.violations.filter(
				(item) => item.rule_id() === "missing-import" || item.rule_id() === "unused-file",
			);
			diagnostics = violations.map((item) => ({ file: item.file(), rule_id: item.rule_id() }));
		} finally {
			await fixture.configuration().close_worker_session();
			if (previous_environment === undefined) {
				delete process.env[NODE_ENV_VARIABLE];
			} else {
				process.env[NODE_ENV_VARIABLE] = previous_environment;
			}
		}
		expect(diagnostics).toEqual([
			{ file: "src/entry.ts", rule_id: "missing-import" },
			{ file: "src/orphan.ts", rule_id: "unused-file" },
		]);
	});
});
