import type process_api from "node:process";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import type { QualityCheckRunnerContract } from "src/task_types";
import { PACKAGE_MANAGER } from "test-runner/constants";
import { QualityCheckProcess } from "test-runner/quality_check_process";
import { TestRunnerArguments } from "test-runner/test_runner_arguments";
import { TestSuiteExecution } from "test-runner/test_suite_execution";
import type {
	CommandRunnerContract,
	PreparedTestExecution,
	QualityCheckProcessOptions,
	QualityStageRequest,
	TestExecutionRequest,
	TestRunnerOutput,
	TestRunnerRequest,
} from "test-runner/types";

/** Responsibilities: _quality check execution_, _test environment preparation_. **/
export class TestExecution {
	private readonly _project_root: string;
	private readonly _quality_checks: QualityCheckRunnerContract;
	private readonly _command_runner: CommandRunnerContract;
	private readonly _output: TestRunnerOutput;
	private readonly _suite_execution: TestSuiteExecution;

	/** Responsibilities: _child commands execution_. **/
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

	/** Responsibilities: _environment creation testing_. **/
	private effective_headless(headless: boolean): boolean {
		const node_process_adapter = new NodeRuntimeAdapter();
		if (headless) {
			return true;
		}
		const ci_key = "CI";
		const inherited_environment = node_process_adapter.environment();
		const inherited_ci = inherited_environment[ci_key];
		if (inherited_ci === "true") {
			return true;
		}
		return false;
	}

	/** Responsibilities: _usage text rendering_. **/
	private help_text(): string {
		return `
Usage: pnpm exec tsx ${this._project_root}/test-runner/cli.ts [options] [jest options]

Builds the CLI, runs TypeScript/Python formatters and quality checks, then the repository tests.

Options:
  --headless         Run tests in headless CI mode
  --skip-quality     Skip formatters and quality checks (the CLI build still runs)
  --skip-tests       Run quality checks without executing Python or Jest tests
  --force-review     Force a review only when a review agent is selected
  --review-agent     Select codex, cx, cxa, or claude. No selection means no review.
  --help             Show this help message

Examples:
  pnpm exec tsx ${this._project_root}/test-runner/cli.ts
  pnpm exec tsx ${this._project_root}/test-runner/cli.ts --runInBand
  pnpm exec tsx ${this._project_root}/test-runner/cli.ts --headless
  pnpm exec tsx ${this._project_root}/test-runner/cli.ts --headless --force-review
  pnpm exec tsx ${this._project_root}/test-runner/cli.ts --skip-quality
  pnpm exec tsx ${this._project_root}/test-runner/cli.ts --skip-tests
`;
	}

	/** Responsibilities: _dependencies installation_. **/
	private install_dependencies(environment: typeof process_api.env): number {
		const ci_key = "CI";
		if (environment[ci_key] === "true") {
			return 0;
		}
		return this.run_command("pnpm", ["--dir", this._project_root, "install"], environment);
	}

	/** Responsibilities: _test execution preparation_. **/
	private prepare_execution(execution: PreparedTestExecution): number {
		const environment = execution.tests.environment;
		const install_status = this.install_dependencies(environment);
		if (install_status !== 0) {
			return install_status;
		}
		this._output.stdout.write("🔎 Building bundled CLI...\n");
		return this.run_command(PACKAGE_MANAGER, ["--dir", this._project_root, "build:cli"], environment);
	}

	/** Responsibilities: _requested quality checks_. **/
	private execute_quality_stage(request: QualityStageRequest): number {
		if (request.skip_quality) {
			if (request.skip_tests) {
				this._output.stdout.write("\n⏭️ Quality checks and tests skipped by request.\n");
			}
			return 0;
		}
		const quality_status = this._quality_checks.run(request.quality_options);
		if (quality_status !== 0) {
			return quality_status;
		}
		if (request.skip_tests) {
			this._output.stdout.write("\n⏭️ Tests skipped by request.\n");
		}
		return 0;
	}

	/** Responsibilities: _requested test-stage completion_. **/
	private execute_test_stage(skip_tests: boolean, test_run: TestExecutionRequest): number {
		if (skip_tests) {
			return 0;
		}
		const test_status = this.run_tests({ ...test_run, dependencies_ready: true });
		if (test_status !== 0) {
			return test_status;
		}
		this._output.stdout.write("\n✅ All tests passed!\n");
		return 0;
	}

	/** Responsibilities: _post-preparation workflow_. **/
	private execute_prepared_stages(execution: PreparedTestExecution): number {
		const quality_status = this.execute_quality_stage(execution.quality);
		if (quality_status !== 0) {
			return quality_status;
		}
		return this.execute_test_stage(execution.quality.skip_tests, execution.tests);
	}

	/** Responsibilities: _test environment setup_. **/
	private request_environment(headless: boolean): typeof process_api.env {
		const node_process_adapter = new NodeRuntimeAdapter();
		return {
			...node_process_adapter.environment(),
			CI: this.effective_headless(headless) ? "true" : "false",
		};
	}

	/** Responsibilities: _test execution plan_. **/
	private prepared_execution(
		request: TestRunnerRequest,
		test_environment: typeof process_api.env,
	): PreparedTestExecution {
		return {
			quality: {
				skip_quality: request.skip_quality,
				skip_tests: request.skip_tests,
				quality_options: {
					force_review: request.force_review,
					review_agent: request.review_agent,
				},
			},
			tests: {
				jest_arguments: request.args,
				environment: test_environment,
				dependencies_ready: true,
			},
		};
	}

	/** Responsibilities: _quality and test workflow_. **/
	private execute_request(runner_request: TestRunnerRequest): number {
		const environment = this.request_environment(runner_request.headless);
		const execution = this.prepared_execution(runner_request, environment);
		const preparation_status = this.prepare_execution(execution);
		if (preparation_status !== 0) {
			return preparation_status;
		}
		return this.execute_prepared_stages(execution);
	}

	/** Responsibilities: _runner state initialization_. **/
	public constructor(options: QualityCheckProcessOptions) {
		this._project_root = options.path_adapter.resolve(options.project_root);
		this._command_runner = options.command_runner;
		this._output = options.output;
		this._suite_execution = new TestSuiteExecution(
			this._project_root,
			options.command_runner,
			options.output,
			options.path_adapter,
		);
		this._quality_checks = new QualityCheckProcess({
			project_root: this._project_root,
			command_runner: options.command_runner,
			output: options.output,
			source_text: options.source_text,
			path_adapter: options.path_adapter,
			operating_system: options.operating_system,
		});
	}

	/** Responsibilities: _repository test execution_. **/
	public run_tests(test_request: TestExecutionRequest): number {
		if (test_request.dependencies_ready !== true) {
			const install_status = this.install_dependencies(test_request.environment);
			if (install_status !== 0) {
				return install_status;
			}
		}
		const python_status = this._suite_execution.run_python_tests(test_request);
		if (python_status !== 0) {
			return python_status;
		}
		return this._suite_execution.run_typescript_tests(test_request);
	}
	/** Responsibilities: _runner requests handling_. **/
	public run(request: TestRunnerRequest): number {
		if (request.help_requested) {
			this._output.stdout.write(this.help_text());
			return 0;
		}
		return this.execute_request(request);
	}

	/** Responsibilities: _raw arguments parsing_. **/
	public run_args(args: readonly string[]): number {
		const parsed_arguments = new TestRunnerArguments(args);
		const request = parsed_arguments.request();
		return this.run(request);
	}
}
