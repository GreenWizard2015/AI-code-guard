import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { NodePathAdapter } from "src/node_path_adapter";
import { DisabledPythonAstProcessLauncher } from "tests/bridge/ts/core/disabled_python_ast_process_launcher";
import "src/core/project-context/lint_project_context_creator";
import "src/lint_stage_timer";
import { describe, expect, test } from "@jest/globals";

import { PythonAstBridge } from "src/core/python-ast/python_ast_bridge";
import { PROJECT_ROOT } from "tests/core/constants";

describe("Python bridge coverage", () => {
	test("uses coverage to launch the bridge when coverage is enabled", () => {
		const coverage_key = "COVERAGE_PROCESS_START";
		const previous = process.env[coverage_key];
		process.env[coverage_key] = ".coveragerc";
		const bridge = new PythonAstBridge({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			process_launcher: new DisabledPythonAstProcessLauncher(),
			reporting_root: PROJECT_ROOT,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		const arguments_list = bridge.bridge_arguments(true);
		if (previous === undefined) {
			delete process.env[coverage_key];
		} else {
			process.env[coverage_key] = previous;
		}
		expect(arguments_list.join("\n")).toBe(`-m\ncoverage\nrun\n--parallel-mode\n${bridge.bridge_path()}\n--batch`);
	});

	test("launches the bridge directly when coverage is disabled", () => {
		const coverage_key = "COVERAGE_PROCESS_START";
		const previous = process.env[coverage_key];
		delete process.env[coverage_key];
		const bridge = new PythonAstBridge({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			process_launcher: new DisabledPythonAstProcessLauncher(),
			reporting_root: PROJECT_ROOT,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		const arguments_list = bridge.bridge_arguments();
		if (previous !== undefined) {
			process.env[coverage_key] = previous;
		}
		expect(arguments_list).toEqual([bridge.bridge_path()]);
	});

	test("keeps batch mode in the direct launch arguments", () => {
		const bridge = new PythonAstBridge({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			process_launcher: new DisabledPythonAstProcessLauncher(),
			reporting_root: PROJECT_ROOT,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		const coverage_key = "COVERAGE_PROCESS_START";
		delete process.env[coverage_key];
		expect(bridge.bridge_arguments(true)).toEqual([bridge.bridge_path(), "--batch"]);
	});
});
