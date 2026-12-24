import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { PythonAstBridge } from "src/core/python-ast/python_ast_bridge";
import { NodePathAdapter } from "src/node_path_adapter";
import { DisabledPythonAstProcessLauncher } from "tests/bridge/ts/core/disabled_python_ast_process_launcher";
import { PROJECT_ROOT } from "tests/core/constants";

describe("Python AST bridge options", () => {
	test("sends source code with the explicit bridge source prefix", () => {
		const bridge = new PythonAstBridge({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			process_launcher: new DisabledPythonAstProcessLauncher(),
			reporting_root: PROJECT_ROOT,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		const options = bridge.bridge_options("class Item:\n    pass\n");

		expect(options.input).toBe("code:class Item:\n    pass\n");
	});

	test("configures persistent worker pipes without launching a process", () => {
		const bridge = new PythonAstBridge({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			process_launcher: new DisabledPythonAstProcessLauncher(),
			reporting_root: PROJECT_ROOT,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		const options = bridge.worker_options();
		const python_path_key = "PYTHONPATH";
		let python_path_configured = false;
		if (options.env !== undefined) {
			python_path_configured = options.env[python_path_key] !== undefined;
		}

		expect({
			stdio_configuration: JSON.stringify(options.stdio),
			python_path_configured,
		}).toEqual({
			stdio_configuration: '["pipe","pipe","pipe"]',
			python_path_configured: true,
		});
	});
});
