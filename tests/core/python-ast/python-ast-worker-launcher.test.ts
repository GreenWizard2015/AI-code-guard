import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { PythonAstBridge } from "src/core/python-ast/python_ast_bridge";
import { NodePathAdapter } from "src/node_path_adapter";
import { DisabledPythonAstProcessLauncher } from "tests/bridge/ts/core/disabled_python_ast_process_launcher";
import { PROJECT_ROOT } from "tests/core/constants";

describe("Python AST worker launcher dependency", () => {
	test("uses the explicitly supplied process launcher", () => {
		const process_launcher = new DisabledPythonAstProcessLauncher();
		const bridge = new PythonAstBridge({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			process_launcher,
			reporting_root: PROJECT_ROOT,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});

		expect(bridge._process_launcher).toBe(process_launcher);
	});

	test("keeps process launchers isolated between bridges", () => {
		const first_launcher = new DisabledPythonAstProcessLauncher();
		const second_launcher = new DisabledPythonAstProcessLauncher();
		const first_bridge = new PythonAstBridge({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			process_launcher: first_launcher,
			reporting_root: PROJECT_ROOT,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		const second_bridge = new PythonAstBridge({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			process_launcher: second_launcher,
			reporting_root: PROJECT_ROOT,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});

		expect({
			first_launcher: first_bridge._process_launcher,
			second_launcher: second_bridge._process_launcher,
		}).toEqual({ first_launcher, second_launcher });
	});
});
