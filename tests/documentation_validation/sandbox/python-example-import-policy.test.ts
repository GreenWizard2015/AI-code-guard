import { describe, expect, jest, test } from "@jest/globals";
import { CliDocumentationValidation } from "documentation_validation/cli_documentation_validation";
import { DocumentationExampleOutput } from "documentation_validation/sandbox/documentation_example_output";
import { DocumentationAssertAdapter } from "documentation_validation/sandbox/typescript/execution/documentation_assert_adapter";
import { TypeScriptExampleVmAdapter } from "documentation_validation/sandbox/typescript/execution/modules/type_script_example_vm_adapter";
import type {
	CallableDocumentationPythonProcessRunner,
	DocumentationExampleExecutorContract,
	DocumentationExampleLintContract,
} from "documentation_validation/types";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { PYTHON_SANDBOX_EXAMPLE } from "tests/documentation_validation/constants";
import { DocumentationProjectFixture } from "tests/documentation_validation/documentation_project_fixture";
import { DocumentationExampleSandboxFixture } from "tests/documentation_validation/sandbox/documentation_example_sandbox_fixture";

describe("Python example import policy", () => {
	test("validates the expanded Python documentation example", () => {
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
		const markdown = [
			"# empty-error-handler",
			"## Good",
			"```py",
			"# File: domain/output.py",
			"class Output:",
			"    def report(self) -> None:",
			'        {% const labels = ["first", "second"] %}',
			"        {% for label in labels %}",
			'        print("{{label}}")',
			"        {% endfor %}",
			"",
			"# File: cli.py",
			"from domain.output import Output",
			"output = Output()",
			"output.report()",
			"```",
		].join("\n");
		const fixture = new DocumentationProjectFixture("/virtual/template-python", {
			"docs/rules/python/empty-error-handler.md": markdown,
		});
		fixture.initialize_sources(new NodePathAdapter());
		const python_runner = jest.fn<CallableDocumentationPythonProcessRunner>(() => ({
			pid: 1,
			output: [],
			stdout: JSON.stringify({ stdout: "first\nsecond\n", exit_code: 0 }),
			stderr: "",
			status: 0,
			signal: null,
		}));
		const sandbox = sandbox_fixture.create(python_runner, new DocumentationExampleOutput(), project_context_adapters);
		const lint_runner: DocumentationExampleLintContract = {
			lint: () => [],
			with_worker: async (operation) => await operation(),
		};
		const validation_runner = new CliDocumentationValidation({
			root: fixture._root,
			rule_ids: ["empty-error-handler"],
			lint_runner,
			executor: sandbox,
			source_io: fixture._source_io,
			path_adapter: new NodePathAdapter(),
		});
		const validation = validation_runner.validate([]);
		const good_results = validation.results.filter(({ example }) => example.kind === "Good");
		const python_input = python_runner.mock.calls.map((invocation) => String(invocation[2].input)).join("\n");

		expect({
			good_results: good_results.map(({ example, passed, structural_errors }) => ({
				kind: example.kind,
				passed,
				structural_errors,
			})),
			python_invocations: python_runner.mock.calls.length,
			expanded_first: python_input.includes('print(\\"first\\")'),
			expanded_second: python_input.includes('print(\\"second\\")'),
			no_template: !python_input.includes("{{label}}"),
		}).toEqual({
			good_results: [{ kind: "Good", passed: true, structural_errors: [] }],
			python_invocations: 1,
			expanded_first: true,
			expanded_second: true,
			no_template: true,
		});
	});

	test("sends expanded Python source to linting", () => {
		const path_adapter = new NodePathAdapter();
		const markdown = [
			"# empty-error-handler",
			"## Good",
			"```py",
			"# File: domain/output.py",
			"class Output:",
			"    def report(self) -> None:",
			'        {% const labels = ["first", "second"] %}',
			"        {% for label in labels %}",
			'        print("{{label}}")',
			"        {% endfor %}",
			"",
			"# File: cli.py",
			"from domain.output import Output",
			"output = Output()",
			"output.report()",
			"```",
		].join("\n");
		const fixture = new DocumentationProjectFixture("/virtual/template-python", {
			"docs/rules/python/empty-error-handler.md": markdown,
		});
		fixture.initialize_sources(path_adapter);
		const linted_source_texts: string[] = [];
		const lint_runner: DocumentationExampleLintContract = {
			lint: (_root, _source, _rule, source_files) => {
				linted_source_texts.push(...source_files.map((source_file) => source_file.text));
				return [];
			},
			with_worker: async (operation) => await operation(),
		};
		const executor: DocumentationExampleExecutorContract = {
			capture_output: () => ({ stdout: "first\nsecond\n", exit_code: 0 }),
		};
		const validation_runner = new CliDocumentationValidation({
			root: fixture._root,
			rule_ids: ["empty-error-handler"],
			lint_runner,
			executor,
			source_io: fixture._source_io,
			path_adapter,
		});
		validation_runner.validate([]);
		const linted_source = linted_source_texts.join("\n");
		expect({
			first_linted: linted_source.includes('print("first")'),
			second_linted: linted_source.includes('print("second")'),
			no_template: !linted_source.includes("{{label}}"),
		}).toEqual({ first_linted: true, second_linted: true, no_template: true });
	});

	test("rejects Python network access before invoking the runtime", () => {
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
			source_files: [{ path: "cli.py", text: "if True: import socket" }],
		};
		const python_runner_mock = jest.fn<CallableDocumentationPythonProcessRunner>();

		const sandbox = sandbox_fixture.create(
			python_runner_mock,
			new DocumentationExampleOutput(),
			project_context_adapters,
		);
		const result = sandbox.capture_output(example);

		expect(result).toEqual({
			stdout: "socket: external module access is not allowed",
			exit_code: 1,
		});
		expect(python_runner_mock).not.toHaveBeenCalled();
	});

	test("allows unittest contracts without enabling discovery APIs", () => {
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
					path: "tests/test_value.py",
					text: "import unittest\nclass TestValue(unittest.TestCase):\n    pass",
				},
				{ path: "cli.py", text: "import tests.test_value" },
			],
		};
		const python_runner_mock = jest.fn<CallableDocumentationPythonProcessRunner>(() => ({
			pid: 1,
			output: [],
			stdout: JSON.stringify({ stdout: "ready\n", exit_code: 0 }),
			stderr: "",
			status: 0,
			signal: null,
		}));
		const result_sandbox = sandbox_fixture.create(
			python_runner_mock,
			new DocumentationExampleOutput(),
			project_context_adapters,
		);
		const result = result_sandbox.capture_output(example);
		const invocations = python_runner_mock.mock.calls.map(([command, arguments_, options]) => ({
			command,
			arguments_prefix: arguments_.slice(0, 2).join(" "),
			input: options.input,
		}));

		expect({ result, invocations }).toEqual({
			result: { stdout: "ready\n", exit_code: 0 },
			invocations: [
				{
					command: "python3",
					arguments_prefix: "-I -S",
					input: expect.stringContaining('"tests/test_value.py"'),
				},
			],
		});
	});

	test("rejects submodule access through an allowed Python standard module", () => {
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
			source_files: [{ path: "cli.py", text: "import dataclasses.sys" }],
		};
		const python_runner_mock = jest.fn<CallableDocumentationPythonProcessRunner>();
		const sandbox = sandbox_fixture.create(
			python_runner_mock,
			new DocumentationExampleOutput(),
			project_context_adapters,
		);
		const result = sandbox.capture_output(example);

		expect(result).toEqual({
			stdout: "dataclasses.sys: external module access is not allowed",
			exit_code: 1,
		});
		expect(python_runner_mock).not.toHaveBeenCalled();
	});

	test("rejects literal Python dynamic imports outside example modules", () => {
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
				{ path: "domain/probe.py", text: 'import importlib\nimportlib.import_module("os")' },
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
			result: { stdout: "os: dynamic imports must target an example source module", exit_code: 1 },
			ran: 0,
		});
	});

	test("rejects Python file access before invoking the runtime", () => {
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
			source_files: [{ path: "cli.py", text: 'open("/tmp/example", "w")' }],
		};
		const python_runner_mock = jest.fn<CallableDocumentationPythonProcessRunner>();
		const sandbox = sandbox_fixture.create(
			python_runner_mock,
			new DocumentationExampleOutput(),
			project_context_adapters,
		);
		const result = sandbox.capture_output(example);

		expect(result).toEqual({
			stdout: "file, dynamic-code, and input operations are not allowed",
			exit_code: 1,
		});
		expect(python_runner_mock).not.toHaveBeenCalled();
	});

	test("allows normal Python dunder methods", () => {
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
					path: "domain/service.py",
					text: 'from __future__ import annotations\n\nclass Service:\n    def __init__(self):\n        self.label = "ready"',
				},
				{ path: "cli.py", text: "from domain.service import Service\nService()" },
			],
		};
		const python_runner_mock = jest.fn<CallableDocumentationPythonProcessRunner>(() => ({
			pid: 1,
			output: [],
			stdout: JSON.stringify({ stdout: "ready\n", exit_code: 0 }),
			stderr: "",
			status: 0,
			signal: null,
		}));
		const sandbox = sandbox_fixture.create(
			python_runner_mock,
			new DocumentationExampleOutput(),
			project_context_adapters,
		);
		const result = sandbox.capture_output(example);

		expect({ result, ran: python_runner_mock.mock.calls.length }).toEqual({
			result: { stdout: "ready\n", exit_code: 0 },
			ran: 1,
		});
	});
});
