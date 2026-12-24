import { join } from "node:path";
import { CliApplication } from "src/core/cli_application";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { CommandLineOptions } from "src/core/support/cli/command_line_options";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { LintStageTimer } from "src/lint_stage_timer";
import { NodePathAdapter } from "src/node_path_adapter";
import type { CliOptions } from "src/task_types";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { DisabledPythonAstProcessLauncher } from "tests/bridge/ts/core/disabled_python_ast_process_launcher";
import { PROJECT_ROOT } from "tests/core/constants";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import type { CommandLineOptionsProjectState, IgnoredSourceCliOutcome } from "tests/core/support/cli/types";

/** Responsibilities: _ignored-source status_, _report presence_. **/
export class CommandLineOptionsProjectCliRunner {
	/** Responsibilities: _ignored-source status_, _report presence_. **/
	public async run_cli_ignoring_source(
		project: CommandLineOptionsProjectState,
		options: CliOptions,
		ignored_source: string,
		source_text: string,
	): Promise<IgnoredSourceCliOutcome> {
		project.source_texts.set(ignored_source, source_text);
		project.io.seed_files(new Map([[ignored_source, source_text]]));
		const ignore_arguments = options.project.ignored_directories.flatMap((directory) => ["--ignore-dir", directory]);
		const arguments_parser = new CommandLineOptions(
			["node", "cli.ts", "--root", options.project.root, ...ignore_arguments],
			new NodePathAdapter(),
		);
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const worker_url_paths_adapter_set_1 = new TypeScriptAstAdapters();
		const worker_url_paths_adapter_bundle_1 = worker_url_paths_adapter_set_1.dependencies();
		const worker_url_paths_typescript_1 = worker_url_paths_adapter_bundle_1.typescript;
		const application = new CliApplication(project.io, project.source_io, {
			python_process_launcher: new DisabledPythonAstProcessLauncher(),
			project_context_adapters,
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(worker_url_paths_typescript_1),
			reporting_root: PROJECT_ROOT,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const result = await application.run_project(arguments_parser.value(), new LintStageTimer());
		const first_package_path = join(project.root, ".ai-code-guard", "agent-tasks", "agent-01.md");
		const report_path = join(project.root, ".ai-code-guard", "report.md");
		const first_package = project.io.file(first_package_path);
		const report = project.io.file(report_path);
		let ignored_source_reported = false;
		if (first_package.path_exists()) {
			ignored_source_reported = first_package.file_text().includes(ignored_source);
		}
		return {
			review_failed: result.review_failed,
			ignored_source_reported,
			report_written: report.path_exists(),
		};
	}
}
