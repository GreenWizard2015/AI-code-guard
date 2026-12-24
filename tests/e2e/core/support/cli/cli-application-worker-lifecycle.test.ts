import { describe, expect, test } from "@jest/globals";

import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";

import { CliApplication } from "src/core/cli_application";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodePathAdapter } from "src/node_path_adapter";
import { ArchitectureReviewFailureTimer } from "tests/bridge/ts/core/architecture_review_failure_timer";
import { PROJECT_ROOT } from "tests/core/constants";
import { CliWorkerLifecycleScenario } from "tests/core/support/cli/cli_worker_lifecycle_scenario";
import { TaskReviewMemoryFixture } from "tests/core/support/cli/task_review_memory_fixture";
import { PythonAstParserEndToEndFixture } from "tests/e2e/core/python-ast/python_ast_parser_end_to_end_fixture";
import { ProjectLintSessionWorkerLeaseScenario } from "tests/e2e/core/support/cli/project_lint_session_worker_lease_scenario";

describe("CLI application Python worker lifecycle", () => {
	test("propagates a failed architecture review", async () => {
		const end_to_end_fixture = new PythonAstParserEndToEndFixture();
		const process_launcher = end_to_end_fixture.process_launcher();
		const crypto_adapter = new NodeCryptoAdapter();
		const node_runtime_adapter = new NodeRuntimeAdapter();
		const scenario = new CliWorkerLifecycleScenario(
			process_launcher,
			new NodePathAdapter(),
			crypto_adapter,
			crypto_adapter,
			node_runtime_adapter,
		);
		const project_setup = new ProjectLintSessionWorkerLeaseScenario();
		const fixture = new TaskReviewMemoryFixture();
		const workspace = fixture.create("def read_value() -> int:\n    return 1\n", "source.py");
		const application = new CliApplication(workspace._io, workspace._source_io, {
			python_process_launcher: process_launcher,
			project_context_adapters: project_setup.project_context_adapters(),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_setup.project_context_adapters().typescript_ast_adapters.typescript),
			reporting_root: PROJECT_ROOT,
			node_runtime_adapter,
		});
		const worker_captured = scenario.capture_worker();
		const timer = new ArchitectureReviewFailureTimer("architecture review failure");
		const run_error_message = await application.run_project(workspace.cli_options(true, true, "codex"), timer).then(
			() => "",
			(reason: unknown) => String(reason),
		);
		await scenario.close();

		expect({ worker_captured, run_error_message }).toEqual({
			worker_captured: true,
			run_error_message: "Error: architecture review failure",
		});
	});

	test("releases the worker lease after an architecture review failure", async () => {
		const end_to_end_fixture = new PythonAstParserEndToEndFixture();
		const process_launcher = end_to_end_fixture.process_launcher();
		const crypto_adapter = new NodeCryptoAdapter();
		const node_runtime_adapter = new NodeRuntimeAdapter();
		const scenario = new CliWorkerLifecycleScenario(
			process_launcher,
			new NodePathAdapter(),
			crypto_adapter,
			crypto_adapter,
			node_runtime_adapter,
		);
		const project_setup = new ProjectLintSessionWorkerLeaseScenario();
		const fixture = new TaskReviewMemoryFixture();
		const workspace = fixture.create("def read_value() -> int:\n    return 1\n", "source.py");
		const application = new CliApplication(workspace._io, workspace._source_io, {
			python_process_launcher: process_launcher,
			project_context_adapters: project_setup.project_context_adapters(),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_setup.project_context_adapters().typescript_ast_adapters.typescript),
			reporting_root: PROJECT_ROOT,
			node_runtime_adapter,
		});
		const observation = await scenario.run_review_failure(application, workspace);

		expect(observation).toEqual({
			worker_captured: true,
			run_error_message: "Error: architecture review failure",
			registry_entry_released: true,
			worker_exited: true,
		});
	});

	test("releases the worker lease when run_project completes", async () => {
		const end_to_end_fixture = new PythonAstParserEndToEndFixture();
		const process_launcher = end_to_end_fixture.process_launcher();
		const crypto_adapter = new NodeCryptoAdapter();
		const node_runtime_adapter = new NodeRuntimeAdapter();
		const scenario = new CliWorkerLifecycleScenario(
			process_launcher,
			new NodePathAdapter(),
			crypto_adapter,
			crypto_adapter,
			node_runtime_adapter,
		);
		const project_setup = new ProjectLintSessionWorkerLeaseScenario();
		const fixture = new TaskReviewMemoryFixture();
		const source = ["def read_value():", "    try:", "        return 1", "    except:", "        return 0"].join("\n");
		const workspace = fixture.create(source, "source.py");
		const application = new CliApplication(workspace._io, workspace._source_io, {
			python_process_launcher: process_launcher,
			project_context_adapters: project_setup.project_context_adapters(),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_setup.project_context_adapters().typescript_ast_adapters.typescript),
			reporting_root: PROJECT_ROOT,
			node_runtime_adapter,
		});
		const observation = await scenario.run_project(application, workspace);

		expect({
			worker_captured: observation.worker_captured,
			report_has_issues: scenario.reports_contain_diagnostics(observation.run),
			lease_count: observation.run.lease_count,
			registry_entry_released: observation.run.registry_entry_released,
			worker_exited: observation.worker_exited,
		}).toEqual({
			worker_captured: true,
			report_has_issues: true,
			lease_count: 0,
			registry_entry_released: true,
			worker_exited: true,
		});
	});

	test("reuses one application for changed Python input without leaving worker leases", async () => {
		const end_to_end_fixture = new PythonAstParserEndToEndFixture();
		const process_launcher = end_to_end_fixture.process_launcher();
		const crypto_adapter = new NodeCryptoAdapter();
		const node_runtime_adapter = new NodeRuntimeAdapter();
		const scenario = new CliWorkerLifecycleScenario(
			process_launcher,
			new NodePathAdapter(),
			crypto_adapter,
			crypto_adapter,
			node_runtime_adapter,
		);
		const project_setup = new ProjectLintSessionWorkerLeaseScenario();
		const fixture = new TaskReviewMemoryFixture();
		const source = ["def read_value():", "    try:", "        return 1", "    except:", "        return 0"].join("\n");
		const workspace = fixture.create(source, "source.py");
		const application = new CliApplication(workspace._io, workspace._source_io, {
			python_process_launcher: process_launcher,
			project_context_adapters: project_setup.project_context_adapters(),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_setup.project_context_adapters().typescript_ast_adapters.typescript),
			reporting_root: PROJECT_ROOT,
			node_runtime_adapter,
		});
		const observation = await scenario.run_changed_input(application, workspace);

		expect({
			worker_captured: observation.worker_captured,
			first_run_has_issues: scenario.reports_contain_diagnostics(observation.first_run),
			second_run_has_issues: scenario.reports_contain_diagnostics(observation.second_run),
			reports_match: scenario.reports_match(observation),
			first_run_released_lease: observation.first_run.registry_entry_released,
			second_run_released_lease: observation.second_run.registry_entry_released,
			first_lease_count: observation.first_run.lease_count,
			second_lease_count: observation.second_run.lease_count,
			worker_exited: observation.worker_exited,
			reports: [observation.first_run.documents, observation.second_run.documents],
		}).toEqual({
			worker_captured: true,
			first_run_has_issues: true,
			second_run_has_issues: true,
			reports_match: true,
			first_run_released_lease: true,
			second_run_released_lease: true,
			first_lease_count: 0,
			second_lease_count: 0,
			worker_exited: true,
			reports: [
				expect.objectContaining({ report: expect.stringContaining("Total issues: 7.") }),
				expect.objectContaining({ report: expect.stringContaining("Total issues: 7.") }),
			],
		});
	});
});
