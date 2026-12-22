import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { LintReportMode } from "src/lint_execution_types";
import { ProjectLintSessionWorkerLeaseScenario } from "tests/e2e/core/support/cli/project_lint_session_worker_lease_scenario";

describe("project lint session worker lease", () => {
	test("[local-process] replaces a closed session and resumes Python lint", async () => {
		const scenario = new ProjectLintSessionWorkerLeaseScenario();
		const setup = scenario.create("module.py", "value = 1\n");
		const { project } = setup;
		const configuration = new LintRunConfiguration(setup.configuration_options);
		configuration.configure_process_launcher(setup.process_launcher);
		const closed_session = configuration.active_worker_session();
		await closed_session.close();
		const report = configuration.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT);
		const active_session = configuration.active_worker_session();
		const report_files = report.report.files.map((file) => file.replace(`${project.root}/`, ""));
		await active_session.close();

		expect({ replaced: active_session !== closed_session, report_files }).toEqual({
			replaced: true,
			report_files: ["module.py"],
		});
	});

	test("[local-process] finishes Python lint while its worker session is active", async () => {
		const scenario = new ProjectLintSessionWorkerLeaseScenario();
		const setup = scenario.create("source.py", "value = 1\n");
		const { project } = setup;
		const configuration = new LintRunConfiguration(setup.configuration_options);
		configuration.configure_process_launcher(setup.process_launcher);
		const worker_session = configuration.active_worker_session();
		const report = configuration.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT);
		const session_active_after_report = worker_session.active();
		await configuration.close_worker_session();

		expect({
			report_file_count: report.report.files.length,
			session_active_after_report,
			session_active_on_close: worker_session.active(),
		}).toEqual({
			report_file_count: 1,
			session_active_after_report: true,
			session_active_on_close: false,
		});
	});

	test("marks the worker session inactive on disposal", async () => {
		const scenario = new ProjectLintSessionWorkerLeaseScenario();
		const setup = scenario.create("source.py", "value = 1\n");
		const { project } = setup;
		const configuration = new LintRunConfiguration(setup.configuration_options);
		configuration.configure_process_launcher(setup.process_launcher);
		configuration.lint_report(project.options(configuration), LintReportMode.IN_MEMORY_PROJECT);
		const worker_session = configuration.active_worker_session();
		const worker = worker_session.worker();
		await configuration.close_worker_session();

		expect({ session_inactive: !worker_session.active(), worker_available_before_close: worker !== undefined }).toEqual(
			{
				session_inactive: true,
				worker_available_before_close: true,
			},
		);
	});

	test("[local-process] reuses its worker across two analyses", async () => {
		const scenario = new ProjectLintSessionWorkerLeaseScenario();
		const setup = scenario.create("source.py", "value = 1\n");
		const { project } = setup;
		const configuration = new LintRunConfiguration(setup.configuration_options);
		configuration.configure_process_launcher(setup.process_launcher);
		const worker = configuration.active_worker_session().worker();
		const options = project.options(configuration);
		const first_report = configuration.lint_report(options, LintReportMode.IN_MEMORY_PROJECT).report;
		const second_report = configuration.lint_report(options, LintReportMode.IN_MEMORY_PROJECT).report;
		const worker_reused = worker === configuration.active_worker_session().worker();
		await configuration.close_worker_session();

		expect({ first_files: first_report.files.length, second_files: second_report.files.length, worker_reused }).toEqual(
			{
				first_files: 1,
				second_files: 1,
				worker_reused: true,
			},
		);
	});

	test("[local-process] completes two independent lint requests", async () => {
		const scenario = new ProjectLintSessionWorkerLeaseScenario();
		const first = scenario.create("first.py", "value = 1\n");
		const second = scenario.create("second.py", "value = 2\n");
		const first_configuration = new LintRunConfiguration(first.configuration_options);
		first_configuration.configure_process_launcher(first.process_launcher);
		const second_configuration = new LintRunConfiguration(second.configuration_options);
		second_configuration.configure_process_launcher(second.process_launcher);
		const first_report = first_configuration.lint_report(
			first.project.options(first_configuration),
			LintReportMode.IN_MEMORY_PROJECT,
		).report;
		const second_report = second_configuration.lint_report(
			second.project.options(second_configuration),
			LintReportMode.IN_MEMORY_PROJECT,
		).report;
		await first_configuration.close_worker_session();
		await second_configuration.close_worker_session();

		expect({ first_files: first_report.files.length, second_files: second_report.files.length }).toEqual({
			first_files: 1,
			second_files: 1,
		});
	});

	test("[local-process] keeps workers separate across lint configurations", async () => {
		const scenario = new ProjectLintSessionWorkerLeaseScenario();
		const first = scenario.create("first.py", "value = 1\n");
		const second = scenario.create("second.py", "value = 2\n");
		const first_configuration = new LintRunConfiguration(first.configuration_options);
		first_configuration.configure_process_launcher(first.process_launcher);
		const second_configuration = new LintRunConfiguration(second.configuration_options);
		second_configuration.configure_process_launcher(second.process_launcher);
		const first_worker = first_configuration.active_worker_session().worker();
		const second_worker = second_configuration.active_worker_session().worker();
		await first_configuration.close_worker_session();
		await second_configuration.close_worker_session();

		expect(first_worker).not.toBe(second_worker);
	});
});
