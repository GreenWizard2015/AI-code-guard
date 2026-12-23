import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import "src/core/project-context/lint_project_context_creator";
import { describe, expect, test } from "@jest/globals";
import { NODE_ENV_VARIABLE } from "src/core/constants";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { LintReportMode } from "src/lint_execution_types";
import type { LintReportOptions } from "src/lint_execution_types";
import { NodePathAdapter } from "src/node_path_adapter";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { InMemoryLintProject } from "tests/core/lint-run-configuration-project";
import { GlobalAnalysisSnapshotScenario } from "tests/core/support/global_analysis_snapshot_scenario";

describe("global analysis cache source snapshots", () => {
	test("constructs an immediately usable Python worker session", async () => {
		const previous_environment = process.env[NODE_ENV_VARIABLE];
		/** Responsibilities: _NODE_ENV restoration_. **/
		const restore_environment = (): void => {
			if (previous_environment === undefined) {
				delete process.env[NODE_ENV_VARIABLE];
			} else {
				process.env[NODE_ENV_VARIABLE] = previous_environment;
			}
		};
		process.env[NODE_ENV_VARIABLE] = "production";
		const scenario = new GlobalAnalysisSnapshotScenario(
			new InMemoryFileIO(),
			new NodePathAdapter(),
			new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters()),
		);
		const configuration = new LintRunConfiguration({
			source_io: scenario.source_io(),
			file_io: scenario.cache_io(),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(scenario.project_context_adapters().typescript_ast_adapters.typescript),
			project_context_adapters: scenario.project_context_adapters(),
			reporting_root: PROJECT_ROOT,
		});
		const session = configuration.active_worker_session();
		const was_active_immediately = session.active();
		/** Responsibilities: _startup batch source classification_. **/
		const startup_source_available = (): boolean => {
			const response = session
				.worker()
				.batch("configuration-startup", new Map([["startup.py", "value = 1\n"]]))
				.result();
			return response.batch_id === "configuration-startup" && response.asts.has("startup.py");
		};
		/** Responsibilities: _worker session closure_, _environment restoration_. **/
		const close_session_and_restore_environment = async (): Promise<void> => {
			try {
				await session.close();
			} finally {
				restore_environment();
			}
		};
		let parsed_source_available = false;

		try {
			parsed_source_available = startup_source_available();
		} finally {
			await close_session_and_restore_environment();
		}

		expect({ was_active_immediately, parsed_source_available }).toEqual({
			was_active_immediately: true,
			parsed_source_available: true,
		});
	});

	test("recognizes a configured Python entry point", () => {
		const previous_environment = process.env[NODE_ENV_VARIABLE];
		/** Responsibilities: _NODE_ENV restoration_. **/
		const restore_environment = (): void => {
			if (previous_environment === undefined) {
				delete process.env[NODE_ENV_VARIABLE];
			} else {
				process.env[NODE_ENV_VARIABLE] = previous_environment;
			}
		};
		process.env[NODE_ENV_VARIABLE] = "production";
		const scenario = new GlobalAnalysisSnapshotScenario(
			new InMemoryFileIO(),
			new NodePathAdapter(),
			new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters()),
		);
		let unused_class_files: string[] = [];
		const configuration = new LintRunConfiguration({
			source_io: scenario.source_io(),
			file_io: scenario.cache_io(),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(scenario.project_context_adapters().typescript_ast_adapters.typescript),
			project_context_adapters: scenario.project_context_adapters(),
			reporting_root: PROJECT_ROOT,
		});
		try {
			scenario.seed_initial_snapshot();
			const result = configuration.lint_report(
				scenario.report_options(scenario.configuration_a()),
				LintReportMode.PROJECT,
			);
			unused_class_files = result.report.violations
				.filter((violation) => violation.rule_id() === "unused-class")
				.map((violation) => violation.file());
		} finally {
			try {
				configuration.close_worker_session();
			} finally {
				restore_environment();
			}
		}
		expect(unused_class_files).toEqual([]);
	});

	test("invalidates cached diagnostics when entry-point registration is removed", () => {
		const previous_environment = process.env[NODE_ENV_VARIABLE];
		/** Responsibilities: _NODE_ENV restoration_. **/
		const restore_environment = (): void => {
			if (previous_environment === undefined) {
				delete process.env[NODE_ENV_VARIABLE];
			} else {
				process.env[NODE_ENV_VARIABLE] = previous_environment;
			}
		};
		process.env[NODE_ENV_VARIABLE] = "production";
		const scenario = new GlobalAnalysisSnapshotScenario(
			new InMemoryFileIO(),
			new NodePathAdapter(),
			new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters()),
		);
		const configuration = new LintRunConfiguration({
			source_io: scenario.source_io(),
			file_io: scenario.cache_io(),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(scenario.project_context_adapters().typescript_ast_adapters.typescript),
			project_context_adapters: scenario.project_context_adapters(),
			reporting_root: PROJECT_ROOT,
		});
		/** Responsibilities: _entry point class diagnostics_. **/
		const unused_class_files_for = (project_configuration: string): string[] => {
			const result = configuration.lint_report(scenario.report_options(project_configuration), LintReportMode.PROJECT);
			return result.report.violations
				.filter((violation) => violation.rule_id() === "unused-class")
				.map((violation) => violation.file());
		};
		/** Responsibilities: _registration snapshot comparison_. **/
		const compare_registration_snapshots = (): string[][] => {
			scenario.seed_initial_snapshot();
			const registered_unused_classes = unused_class_files_for(scenario.configuration_a());
			scenario.update_cached_configuration();
			const unregistered_unused_classes = unused_class_files_for(scenario.configuration_b());
			return [registered_unused_classes, unregistered_unused_classes];
		};
		let results: string[][] = [];
		try {
			results = compare_registration_snapshots();
		} finally {
			try {
				configuration.close_worker_session();
			} finally {
				restore_environment();
			}
		}
		expect(results).toEqual([[], ["tools/webmcp_project/plugin.py"]]);
	});

	test("returns Python project import and reachability diagnostics from the lint report itself", async () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const previous_environment = process.env[NODE_ENV_VARIABLE];
		process.env[NODE_ENV_VARIABLE] = "production";
		const project = new InMemoryLintProject(
			{
				"tools/app/main.py": "import tools.app.missing\nvalue = 1\n",
				"tools/app/orphan.py": "value = 2\n",
			},
			new InMemoryFileIO(),
			adapter_fixture_1.adapters(),
		);
		project.initialize_sources();
		const configuration = new LintRunConfiguration({
			source_io: project._source_io,
			file_io: project._file_io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(adapter_fixture_1.adapters().typescript_ast_adapters.typescript),
			project_context_adapters: adapter_fixture_1.adapters(),
			reporting_root: PROJECT_ROOT,
		});
		const report = configuration.lint_report(
			project.options(configuration, [], ["tools/app/main.py"]),
			LintReportMode.PROJECT,
		).report;
		const project_rules = report.violations
			.filter((item) => item.rule_id() === "missing-import" || item.rule_id() === "unused-file")
			.map((item) => [item.file(), item.rule_id()]);
		try {
			await configuration.close_worker_session();
		} finally {
			if (previous_environment === undefined) {
				delete process.env[NODE_ENV_VARIABLE];
			} else {
				process.env[NODE_ENV_VARIABLE] = previous_environment;
			}
		}

		expect(project_rules).toEqual([
			["tools/app/main.py", "missing-import"],
			["tools/app/orphan.py", "unused-file"],
		]);
	});

	test("evaluates Python directory ignore rules from each run snapshot", async () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const previous_environment = process.env[NODE_ENV_VARIABLE];
		/** Responsibilities: _NODE_ENV restoration_. **/
		const restore_environment = (): void => {
			if (previous_environment === undefined) {
				delete process.env[NODE_ENV_VARIABLE];
			} else {
				process.env[NODE_ENV_VARIABLE] = previous_environment;
			}
		};
		process.env[NODE_ENV_VARIABLE] = "production";
		const project = new InMemoryLintProject(
			{
				"tools/app/main.py": "value = 1\n",
				".gitignore": ".ai-code-guard/\n",
			},
			new InMemoryFileIO(),
			adapter_fixture_1.adapters(),
		);
		project.initialize_sources();
		const configuration = new LintRunConfiguration({
			source_io: project._source_io,
			file_io: project._file_io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(adapter_fixture_1.adapters().typescript_ast_adapters.typescript),
			project_context_adapters: adapter_fixture_1.adapters(),
			reporting_root: PROJECT_ROOT,
		});
		/** Responsibilities: _ignored directory diagnostic lookup_. **/
		const has_ignored_directory_violation = (report_options: LintReportOptions): boolean => {
			const report = configuration.lint_report(report_options, LintReportMode.PROJECT).report;
			return report.violations.some((item) => item.rule_id() === "ai-code-guard-directory-ignored");
		};
		/** Responsibilities: _snapshot ignore result comparison_. **/
		const snapshot_ignore_results = (): {
			initial_ignored_violation: boolean;
			ignored_after_snapshot_change: boolean;
		} => {
			const options = project.options(configuration);
			const initial_ignored_violation = has_ignored_directory_violation(options);
			const changed_snapshot = new Map(project._source_texts);
			changed_snapshot.set(`${project.root}/.gitignore`, "");
			const ignored_after_snapshot_change = has_ignored_directory_violation({
				...options,
				source_texts: changed_snapshot,
			});
			return { initial_ignored_violation, ignored_after_snapshot_change };
		};
		const results = snapshot_ignore_results();
		try {
			await configuration.close_worker_session();
		} finally {
			restore_environment();
		}

		expect(results).toEqual({ initial_ignored_violation: false, ignored_after_snapshot_change: true });
	});
});
