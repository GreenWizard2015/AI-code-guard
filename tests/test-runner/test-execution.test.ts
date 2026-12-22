import "src/core/project-context/lint_project_context_creator";
import "src/lint_stage_timer";
import { delimiter } from "node:path";
import { PassThrough } from "node:stream";
import { describe, expect, test } from "@jest/globals";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodePlatformAdapter } from "src/node_platform_adapter";
import { NODE_VM_MODULES_ARGUMENT } from "test-runner/constants";
import { TestExecution } from "test-runner/test_execution";
import { CommandExecutionTestDouble } from "tests/core/command_execution_test_double";
import { PROJECT_ROOT } from "tests/core/constants";

describe("test execution commands", () => {
	test("stops when dependency installation fails", () => {
		const runner = new CommandExecutionTestDouble([3]);
		const execution = new TestExecution({
			project_root: PROJECT_ROOT,
			command_runner: runner,
			output: { stdout: new PassThrough(), stderr: new PassThrough() },
			source_text: new SourceText(),
			path_adapter: new NodePathAdapter(),
			operating_system: new NodePlatformAdapter(),
		});
		const exit_code = execution.run_tests({
			jest_arguments: [],
			environment: { ...process.env, CI: "false" },
			dependencies_ready: false,
		});

		const calls = runner.snapshot().calls.map((call) => call.join(" "));
		expect({
			exit_code,
			call_count: calls.length,
			commands: calls,
		}).toEqual({
			exit_code: 3,
			call_count: 1,
			commands: [`pnpm --dir ${PROJECT_ROOT} install`],
		});
	});

	test("installs dependencies before running both test suites", () => {
		const runner = new CommandExecutionTestDouble([0, 0, 0]);
		const execution = new TestExecution({
			project_root: PROJECT_ROOT,
			command_runner: runner,
			output: { stdout: new PassThrough(), stderr: new PassThrough() },
			source_text: new SourceText(),
			path_adapter: new NodePathAdapter(),
			operating_system: new NodePlatformAdapter(),
		});
		const exit_code = execution.run_tests({
			jest_arguments: [],
			environment: { ...process.env, CI: "false" },
			dependencies_ready: false,
		});

		const calls = runner.snapshot().calls.map((call) => call.join(" "));
		expect({
			exit_code,
			call_count: calls.length,
			install_command: calls[0],
			python_tests_command: calls[1],
			jest_command: calls[2],
		}).toEqual({
			exit_code: 0,
			call_count: 3,
			install_command: `pnpm --dir ${PROJECT_ROOT} install`,
			python_tests_command: `python3 -m pytest ${PROJECT_ROOT}/tests/python-bridge ${PROJECT_ROOT}/tests/e2e`,
			jest_command: `pnpm --dir ${PROJECT_ROOT} exec jest`,
		});
	});

	test("forwards Python bridge paths and project working directories", () => {
		const pythonpath_variable = "PYTHONPATH";
		const runner = new CommandExecutionTestDouble([0, 0]);
		const execution = new TestExecution({
			project_root: PROJECT_ROOT,
			command_runner: runner,
			output: { stdout: new PassThrough(), stderr: new PassThrough() },
			source_text: new SourceText(),
			path_adapter: new NodePathAdapter(),
			operating_system: new NodePlatformAdapter(),
		});
		const exit_code = execution.run_tests({
			jest_arguments: [],
			environment: { ...process.env, CI: "true" },
			dependencies_ready: false,
		});
		const snapshot = runner.snapshot();
		const python_paths = snapshot.environments.map((environment) => environment[pythonpath_variable]);
		expect({
			exit_code,
			python_paths,
			working_directories: snapshot.working_directories,
		}).toEqual({
			exit_code: 0,
			python_paths: [
				`${PROJECT_ROOT}/src/python-bridge${delimiter}${PROJECT_ROOT}/tests/python-bridge${delimiter}${PROJECT_ROOT}/tests/e2e/python-bridge`,
				undefined,
			],
			working_directories: [PROJECT_ROOT, PROJECT_ROOT],
		});
	});

	test("preserves inherited CI mode in all child environments", () => {
		const ci_variable = "CI";
		const previous_ci = process.env[ci_variable];
		let ci_values: Array<string | undefined> = [];
		process.env[ci_variable] = "true";
		try {
			const runner = new CommandExecutionTestDouble([0, 0, 0]);
			const execution = new TestExecution({
				project_root: PROJECT_ROOT,
				command_runner: runner,
				output: { stdout: new PassThrough(), stderr: new PassThrough() },
				source_text: new SourceText(),
				path_adapter: new NodePathAdapter(),
				operating_system: new NodePlatformAdapter(),
			});
			execution.run_args(["--skip-quality"]);
			const snapshot = runner.snapshot();
			ci_values = snapshot.environments.map((environment) => environment[ci_variable]);
		} finally {
			if (previous_ci === undefined) {
				delete process.env[ci_variable];
			} else {
				process.env[ci_variable] = previous_ci;
			}
		}
		expect({
			environment_count: ci_values.length,
			first_ci_value: ci_values[0],
			second_ci_value: ci_values[1],
			third_ci_value: ci_values[2],
			restored_ci_value: process.env[ci_variable],
		}).toEqual({
			environment_count: 3,
			first_ci_value: "true",
			second_ci_value: "true",
			third_ci_value: "true",
			restored_ci_value: previous_ci,
		});
	});

	test("runs the build and both test suites when quality checks are skipped", () => {
		const ci_variable = "CI";
		const previous_ci = process.env[ci_variable];
		let commands: string[] = [];
		process.env[ci_variable] = "true";
		try {
			const runner = new CommandExecutionTestDouble([0, 0, 0]);
			const execution = new TestExecution({
				project_root: PROJECT_ROOT,
				command_runner: runner,
				output: { stdout: new PassThrough(), stderr: new PassThrough() },
				source_text: new SourceText(),
				path_adapter: new NodePathAdapter(),
				operating_system: new NodePlatformAdapter(),
			});
			execution.run_args(["--skip-quality"]);
			const snapshot = runner.snapshot();
			commands = snapshot.calls.map((call) => call.join(" "));
		} finally {
			if (previous_ci === undefined) {
				delete process.env[ci_variable];
			} else {
				process.env[ci_variable] = previous_ci;
			}
		}
		expect({
			call_count: commands.length,
			build_command: commands[0],
			python_tests_command: commands[1],
			jest_command: commands[2],
			restored_ci_value: process.env[ci_variable],
		}).toEqual({
			call_count: 3,
			build_command: `pnpm --dir ${PROJECT_ROOT} build:cli`,
			python_tests_command: `python3 -m pytest ${PROJECT_ROOT}/tests/python-bridge ${PROJECT_ROOT}/tests/e2e`,
			jest_command: `pnpm --dir ${PROJECT_ROOT} exec jest`,
			restored_ci_value: previous_ci,
		});
	});

	test("preserves inherited Node options when adding the Jest VM option", () => {
		const node_options_variable = "NODE_OPTIONS";
		const inherited_node_option = "--trace-warnings";
		const runner = new CommandExecutionTestDouble([0, 0]);
		const execution = new TestExecution({
			project_root: PROJECT_ROOT,
			command_runner: runner,
			output: { stdout: new PassThrough(), stderr: new PassThrough() },
			source_text: new SourceText(),
			path_adapter: new NodePathAdapter(),
			operating_system: new NodePlatformAdapter(),
		});
		const exit_code = execution.run_tests({
			jest_arguments: [],
			environment: { ...process.env, CI: "true", NODE_OPTIONS: inherited_node_option },
			dependencies_ready: false,
		});
		const snapshot = runner.snapshot();
		const commands_and_node_options = snapshot.calls.map((call, index) => {
			const environment = snapshot.environments[index];
			let node_options: string | undefined;
			if (environment !== undefined) {
				node_options = environment[node_options_variable];
			}
			return [call[0], node_options];
		});

		expect({
			exit_code,
			commands_and_node_options,
		}).toEqual({
			exit_code: 0,
			commands_and_node_options: [
				["python3", inherited_node_option],
				["pnpm", `${inherited_node_option} ${NODE_VM_MODULES_ARGUMENT}`],
			],
		});
	});

	test("sets the Jest VM option when inherited Node options are unset", () => {
		const node_options_variable = "NODE_OPTIONS";
		const environment: NodeJS.ProcessEnv = { ...process.env, CI: "true" };
		delete environment[node_options_variable];
		const runner = new CommandExecutionTestDouble([0, 0]);
		const execution = new TestExecution({
			project_root: PROJECT_ROOT,
			command_runner: runner,
			output: { stdout: new PassThrough(), stderr: new PassThrough() },
			source_text: new SourceText(),
			path_adapter: new NodePathAdapter(),
			operating_system: new NodePlatformAdapter(),
		});
		execution.run_tests({ jest_arguments: [], environment, dependencies_ready: false });
		const snapshot = runner.snapshot();

		expect(snapshot.environments.map((child_environment) => child_environment[node_options_variable])).toEqual([
			undefined,
			NODE_VM_MODULES_ARGUMENT,
		]);
	});
});
