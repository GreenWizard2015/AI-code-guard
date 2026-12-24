import type process_api from "node:process";
import { PYTHON_AST_STAGE_PREFIX } from "src/constants";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import {
	END_TO_END_TEST_DIRECTORY,
	JEST_EXECUTABLE,
	NODE_OPTIONS_VARIABLE,
	NODE_VM_MODULES_ARGUMENT,
	PACKAGE_MANAGER,
	PYTEST_MODULE,
	PYTHON_BRIDGE_DIRECTORY,
	PYTHON_EXECUTABLE,
	PYTHON_TEST_DIRECTORY,
} from "test-runner/constants";
import type { CommandRunnerContract, TestExecutionRequest, TestRunnerOutput } from "test-runner/types";

/** Responsibilities: _Python suite execution_, _TypeScript suite execution_. **/
export class TestSuiteExecution {
	private readonly _project_root: string;
	private readonly _command_runner: CommandRunnerContract;
	private readonly _output: TestRunnerOutput;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _suite child command execution_. **/
	private run_command(
		command: string,
		command_arguments: readonly string[],
		command_environment: typeof process_api.env,
	): number {
		const result = this._command_runner.run(command, command_arguments, command_environment, this._project_root);
		if (result.error_message.length > 0) {
			this._output.stderr.write(`Failed to start ${command}: ${result.error_message}\n`);
			return 1;
		}
		return result.status;
	}

	/** Responsibilities: _Python test environment_. **/
	private python_test_environment(parent_environment: typeof process_api.env): typeof process_api.env {
		return {
			...parent_environment,
			PYTHONPATH: [
				this._path_adapter.join(this._project_root, PYTHON_BRIDGE_DIRECTORY),
				this._path_adapter.join(this._project_root, PYTHON_TEST_DIRECTORY),
				this._path_adapter.join(this._project_root, END_TO_END_TEST_DIRECTORY, PYTHON_AST_STAGE_PREFIX),
			].join(this._path_adapter.delimiter()),
		};
	}

	/** Responsibilities: _suite executor initialization_. **/
	public constructor(
		project_root: string,
		command_runner: CommandRunnerContract,
		output: TestRunnerOutput,
		path_adapter: NodePathAdapterProtocol,
	) {
		this._project_root = project_root;
		this._command_runner = command_runner;
		this._output = output;
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _TypeScript suite handling_. **/
	public run_typescript_tests(jest_run: TestExecutionRequest): number {
		const { jest_arguments, environment } = jest_run;
		const node_options = [environment[NODE_OPTIONS_VARIABLE], NODE_VM_MODULES_ARGUMENT].filter(Boolean).join(" ");
		return this.run_command(
			PACKAGE_MANAGER,
			["--dir", this._project_root, "exec", JEST_EXECUTABLE, ...jest_arguments],
			{
				...environment,
				[NODE_OPTIONS_VARIABLE]: node_options,
			},
		);
	}

	/** Responsibilities: _Python suite handling_. **/
	public run_python_tests(test_run: TestExecutionRequest): number {
		const { environment: test_environment } = test_run;
		return this.run_command(
			PYTHON_EXECUTABLE,
			[
				"-m",
				PYTEST_MODULE,
				this._path_adapter.join(this._project_root, PYTHON_TEST_DIRECTORY),
				this._path_adapter.join(this._project_root, END_TO_END_TEST_DIRECTORY),
			],
			this.python_test_environment(test_environment),
		);
	}
}
