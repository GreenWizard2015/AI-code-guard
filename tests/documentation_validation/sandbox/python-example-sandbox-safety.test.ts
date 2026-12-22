import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { describe, expect, jest, test } from "@jest/globals";
import { DocumentationExampleOutput } from "documentation_validation/sandbox/documentation_example_output";
import { DocumentationAssertAdapter } from "documentation_validation/sandbox/typescript/execution/documentation_assert_adapter";
import { TypeScriptExampleVmAdapter } from "documentation_validation/sandbox/typescript/execution/modules/type_script_example_vm_adapter";
import type { CallableDocumentationPythonProcessRunner } from "documentation_validation/types";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { PYTHON_SANDBOX_EXAMPLE } from "tests/documentation_validation/constants";
import { DocumentationExampleSandboxFixture } from "tests/documentation_validation/sandbox/documentation_example_sandbox_fixture";

describe("DocumentationExampleSandbox orchestration", () => {
	test("decodes the Python exception type and message returned by the worker", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const sandbox_fixture = new DocumentationExampleSandboxFixture(
			new TypeScriptExampleVmAdapter(),
			new DocumentationAssertAdapter(),
		);
		const python_runner = jest.fn<CallableDocumentationPythonProcessRunner>(() => ({
			pid: 1,
			output: [],
			stdout: JSON.stringify({ stdout: "", exit_code: 1, error: "NameError: missing value" }),
			stderr: "",
			status: 0,
			signal: null,
		}));
		const result_sandbox = sandbox_fixture.create(
			python_runner,
			new DocumentationExampleOutput(),
			project_context_adapters,
		);
		const result = result_sandbox.capture_output(PYTHON_SANDBOX_EXAMPLE);

		expect(result).toEqual({ stdout: "NameError: missing value", exit_code: 1 });
	});

	test("rejects Python runtime introspection before invoking the runtime", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const sandbox_fixture = new DocumentationExampleSandboxFixture(
			new TypeScriptExampleVmAdapter(),
			new DocumentationAssertAdapter(),
		);
		const example = {
			...PYTHON_SANDBOX_EXAMPLE,
			source_files: [{ path: "cli.py", text: "value.__class__.__subclasses__()" }],
		};
		const python_runner_mock = jest.fn<CallableDocumentationPythonProcessRunner>();
		const sandbox = sandbox_fixture.create(
			python_runner_mock,
			new DocumentationExampleOutput(),
			project_context_adapters,
		);
		const result = sandbox.capture_output(example);

		expect({ result, ran: python_runner_mock.mock.calls.length }).toEqual({
			result: { stdout: "runtime introspection access is not allowed", exit_code: 1 },
			ran: 0,
		});
	});

	test("rejects dynamically assembled access to Python function globals", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const sandbox_fixture = new DocumentationExampleSandboxFixture(
			new TypeScriptExampleVmAdapter(),
			new DocumentationAssertAdapter(),
		);
		const example = {
			...PYTHON_SANDBOX_EXAMPLE,
			source_files: [
				{ path: "domain/probe.py", text: 'object.__getattribute__(print, "__" + "globals__")' },
				{ path: "cli.py", text: "import domain.probe" },
			],
		};
		const python_runner_mock = jest.fn<CallableDocumentationPythonProcessRunner>();
		const sandbox = sandbox_fixture.create(
			python_runner_mock,
			new DocumentationExampleOutput(),
			project_context_adapters,
		);
		const result = sandbox.capture_output(example);

		expect({ result, ran: python_runner_mock.mock.calls.length }).toEqual({
			result: { stdout: "runtime introspection access is not allowed", exit_code: 1 },
			ran: 0,
		});
	});

	test("rejects Python traceback access to the sandbox frame", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const sandbox_fixture = new DocumentationExampleSandboxFixture(
			new TypeScriptExampleVmAdapter(),
			new DocumentationAssertAdapter(),
		);
		const example = {
			...PYTHON_SANDBOX_EXAMPLE,
			source_files: [
				{
					path: "domain/probe.py",
					text: "try:\n    raise ValueError()\nexcept ValueError as error:\n    error.__traceback__.tb_frame.f_globals",
				},
				{ path: "cli.py", text: "import domain.probe" },
			],
		};
		const python_runner_mock = jest.fn<CallableDocumentationPythonProcessRunner>();
		const sandbox = sandbox_fixture.create(
			python_runner_mock,
			new DocumentationExampleOutput(),
			project_context_adapters,
		);
		const result = sandbox.capture_output(example);

		expect({ result, ran: python_runner_mock.mock.calls.length }).toEqual({
			result: { stdout: "runtime introspection access is not allowed", exit_code: 1 },
			ran: 0,
		});
	});

	test("rejects output written directly by a Python CLI entrypoint", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const sandbox_fixture = new DocumentationExampleSandboxFixture(
			new TypeScriptExampleVmAdapter(),
			new DocumentationAssertAdapter(),
		);
		const example = {
			...PYTHON_SANDBOX_EXAMPLE,
			source_files: [{ path: "cli.py", text: 'print("ready")' }],
		};
		const python_runner_mock = jest.fn<CallableDocumentationPythonProcessRunner>();

		const sandbox = sandbox_fixture.create(
			python_runner_mock,
			new DocumentationExampleOutput(),
			project_context_adapters,
		);
		const result = sandbox.capture_output(example);

		expect(result).toEqual({
			stdout: "cli.py: CLI entrypoints must not write output",
			exit_code: 1,
		});
		expect(python_runner_mock).not.toHaveBeenCalled();
	});

	test("rejects output emitted during Python module import", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const sandbox_fixture = new DocumentationExampleSandboxFixture(
			new TypeScriptExampleVmAdapter(),
			new DocumentationAssertAdapter(),
		);
		const example = {
			...PYTHON_SANDBOX_EXAMPLE,
			source_files: [
				{ path: "src/documentation_output.py", text: 'print("example")' },
				{ path: "cli.py", text: "import src.documentation_output" },
			],
		};
		const python_runner_mock = jest.fn<CallableDocumentationPythonProcessRunner>();
		const result_sandbox = sandbox_fixture.create(
			python_runner_mock,
			new DocumentationExampleOutput(),
			project_context_adapters,
		);
		const result = result_sandbox.capture_output(example);

		expect({ result, runtime_started: python_runner_mock.mock.calls.length }).toEqual({
			result: {
				stdout: "src/documentation_output.py: imported modules must write output from a called function or method",
				exit_code: 1,
			},
			runtime_started: 0,
		});
	});

	test("runs a safe Python example with the CLI source and isolated interpreter flags", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const sandbox_fixture = new DocumentationExampleSandboxFixture(
			new TypeScriptExampleVmAdapter(),
			new DocumentationAssertAdapter(),
		);
		const python_runner = jest.fn<CallableDocumentationPythonProcessRunner>(() => ({
			pid: 1,
			output: [],
			stdout: JSON.stringify({ stdout: "ready\n", exit_code: 0 }),
			stderr: "",
			status: 0,
			signal: null,
		}));

		const sandbox = sandbox_fixture.create(
			python_runner,
			new DocumentationExampleOutput(),
			project_context_adapters,
		);
		const result = sandbox.capture_output(PYTHON_SANDBOX_EXAMPLE);
		const invocations = python_runner.mock.calls.map(([command, arguments_, options]) => ({
			command,
			argument_isolated: arguments_[0],
			argument_no_site: arguments_[1],
			argument_command: arguments_[2],
			source: arguments_[3],
			options: { cwd: options.cwd, env: options.env, timeout: options.timeout },
		}));

		expect({ result, invocations }).toEqual({
			result: { stdout: "ready\n", exit_code: 0 },
			invocations: [
				{
					command: "python3",
					argument_isolated: "-I",
					argument_no_site: "-S",
					argument_command: "-c",
					source: expect.stringContaining("source_files"),
					options: { cwd: "/", env: {}, timeout: 1000 },
				},
			],
		});
	});
});
