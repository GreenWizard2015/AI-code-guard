import type { LintRunConfigurationOptions } from "src/core/lint-run/types";
import type { LintProjectContextCreator } from "src/core/project-context/lint_project_context_creator";
import type { LintProjectContextCreatorOptions } from "src/core/project-context/types";
import type { PythonAstProcessLauncherContract } from "src/python_protocols";
import type { InMemoryLintProject } from "tests/core/lint-run-configuration-project";

/** Project source setup prepared for E2E boundary scenarios. **/
export type SourceContextSetup = {
	context_creator_options: LintProjectContextCreatorOptions;
	snapshot: ReturnType<LintProjectContextCreator["snapshot"]>;
	project_files: readonly string[];
	source_texts: Map<string, string>;
	root: string;
	source_file: string;
};

/** Worker lease scenario result with its exact source path. **/
export type WorkerLeaseProjectResult = {
	project: InMemoryLintProject;
	configuration_options: LintRunConfigurationOptions;
	process_launcher: PythonAstProcessLauncherContract;
};
