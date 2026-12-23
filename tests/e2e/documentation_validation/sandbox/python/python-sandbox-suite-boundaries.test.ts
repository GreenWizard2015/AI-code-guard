import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, test } from "@jest/globals";
import { DocumentationExampleOutput } from "documentation_validation/sandbox/documentation_example_output";
import { PythonSandboxResult } from "documentation_validation/sandbox/python/python_sandbox_result";
import { DocumentationAssertAdapter } from "documentation_validation/sandbox/typescript/execution/documentation_assert_adapter";
import { TypeScriptExampleVmAdapter } from "documentation_validation/sandbox/typescript/execution/modules/type_script_example_vm_adapter";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PythonSandboxRuntimeExampleBuilder } from "tests/bridge/ts/documentation_validation/python_sandbox_runtime_example_builder";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { DocumentationExampleSandboxFixture } from "tests/documentation_validation/sandbox/documentation_example_sandbox_fixture";

describe("Python sandbox suite boundaries", () => {
	test("keeps result decoding and sandbox orchestration in separate top-level suites", () => {
		const result_test_source = readFileSync(
			"tests/documentation_validation/sandbox/python/python-sandbox-result.test.ts",
			"utf8",
		);
		const orchestration_test_source = readFileSync(
			"tests/documentation_validation/sandbox/python-example-sandbox-safety.test.ts",
			"utf8",
		);
		const sandbox_result = new PythonSandboxResult({
			pid: 1,
			output: [],
			status: 2,
			stdout: "partial output",
			stderr: "interpreter failed",
			signal: null,
		});
		const result_describes = result_test_source.match(/\bdescribe\s*\(/g);
		const orchestration_describes = orchestration_test_source.match(/\bdescribe\s*\(/g);
		let result_describe_count = 0;
		if (result_describes !== null) {
			result_describe_count = result_describes.length;
		}
		let orchestration_describe_count = 0;
		if (orchestration_describes !== null) {
			orchestration_describe_count = orchestration_describes.length;
		}

		expect({
			result_suite: result_test_source.includes('describe("PythonSandboxResult decoding"'),
			orchestration_suite: orchestration_test_source.includes('describe("DocumentationExampleSandbox orchestration"'),
			result_describe_count,
			orchestration_describe_count,
			decoded_result: sandbox_result.execution(),
		}).toEqual({
			result_suite: true,
			orchestration_suite: true,
			result_describe_count: 1,
			orchestration_describe_count: 1,
			decoded_result: { stdout: "interpreter failed", exit_code: 2 },
		});
	});

	test("[local-process] decodes output from the production Python sandbox worker", () => {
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
		const example_builder = new PythonSandboxRuntimeExampleBuilder();
		example_builder.add_source_file({
			path: "domain/output.py",
			text: 'def write_output():\n    print("python sandbox production target")\n',
		});
		example_builder.add_source_file({
			path: "cli.py",
			text: "from domain.output import write_output\nwrite_output()\n",
		});
		const sandbox = sandbox_fixture.create(spawnSync, new DocumentationExampleOutput(), project_context_adapters);

		const result = sandbox.capture_output(example_builder.build());

		expect(result).toEqual({
			stdout: "python sandbox production target\n",
			exit_code: 0,
			error: "",
		});
	});
});
