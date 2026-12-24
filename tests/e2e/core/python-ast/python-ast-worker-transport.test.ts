import { spawn, spawnSync } from "node:child_process";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { PYTHON_AST_WORKER_IO_TIMEOUT_MS } from "src/core/python-ast/constants";
import { NodePathAdapter } from "src/node_path_adapter";

import { NodePythonAstProcessLauncher } from "src/core/python-ast/node_python_ast_process_launcher";
import { PythonAstBridge } from "src/core/python-ast/python_ast_bridge";
import { PythonAstWorker } from "src/core/python-ast/python_ast_worker.mjs";
import { PROJECT_ROOT } from "tests/core/constants";
import { PythonWorkerEventLoopScenario } from "tests/e2e/core/python-ast/python_worker_event_loop_scenario";

describe("Python AST worker transport", () => {
	test("keeps the Node event loop alive until the worker exit is observed", async () => {
		const process_launcher = new NodePythonAstProcessLauncher(spawn, spawnSync);
		const bridge = new PythonAstBridge({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			process_launcher,
			reporting_root: PROJECT_ROOT,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		const scenario = new PythonWorkerEventLoopScenario(bridge, process.cwd());
		await expect(scenario.result()).resolves.toBe("worker exit observed");
	});

	test("returns despite warning output larger than the stderr pipe", async () => {
		const process_launcher = new NodePythonAstProcessLauncher(spawn, spawnSync);
		const bridge = new PythonAstBridge({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			process_launcher,
			reporting_root: PROJECT_ROOT,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		const worker_options = bridge.worker_options();
		const worker = new PythonAstWorker({
			arguments_list: bridge.worker_arguments(),
			options: {
				...worker_options,
				env: { ...worker_options.env, PYTHONWARNINGS: "always" },
			},
			persistent: true,
			io_timeout_ms: PYTHON_AST_WORKER_IO_TIMEOUT_MS,
			process_launcher: bridge._process_launcher,
		});
		const source = `value = ${"'\\q' ".repeat(5000)}\n`;
		let ast_names: string[] = [];
		try {
			const sources = new Map(Object.entries({ "warnings.py": source }));
			const result = worker.batch_result("warnings", sources);
			ast_names = [...result.asts.keys()];
		} finally {
			worker.close();
			await worker.wait_for_exit();
		}
		expect(ast_names).toEqual(["warnings.py"]);
	});

	test("drains a large response before writing the next large batch and routes both batch ids", async () => {
		const process_launcher = new NodePythonAstProcessLauncher(spawn, spawnSync);
		const bridge = new PythonAstBridge({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			process_launcher,
			reporting_root: PROJECT_ROOT,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		const io_timeout_ms = 4_000;
		const worker = new PythonAstWorker({
			arguments_list: bridge.worker_arguments(),
			options: bridge.worker_options(),
			persistent: true,
			io_timeout_ms,
			process_launcher: bridge._process_launcher,
		});
		const payload_size = 256 * 1024;
		const large_response_source = `payload = "${"x".repeat(payload_size)}"\n`;
		const large_request_source = `# ${"r".repeat(payload_size)}\nrequest_value = 2\n`;
		let observed: {
			first_batch_id: string;
			first_ast_size: number;
			second_batch_id: string;
			second_ast_names: string[];
		} = {
			first_batch_id: "",
			first_ast_size: 0,
			second_batch_id: "",
			second_ast_names: [],
		};
		try {
			worker.start_batch("large-response-batch", new Map([["large-response.py", large_response_source]]));
			worker.start_batch("large-request-batch", new Map([["large-request.py", large_request_source]]));

			const second = worker.complete_batch("large-request-batch");
			const first = worker.complete_batch("large-response-batch");
			const first_ast_text = JSON.stringify(first.asts.get("large-response.py")) ?? "";
			observed = {
				first_batch_id: first.batch_id,
				first_ast_size: first_ast_text.length,
				second_batch_id: second.batch_id,
				second_ast_names: [...second.asts.keys()],
			};
		} finally {
			worker.close();
			await worker.wait_for_exit();
		}
		expect(observed).toEqual({
			first_batch_id: "large-response-batch",
			first_ast_size: expect.any(Number),
			second_batch_id: "large-request-batch",
			second_ast_names: ["large-request.py"],
		});
		expect(observed.first_ast_size).toBeGreaterThan(payload_size);
	}, 15_000);

	test("keeps valid unicode Python expressions in the batch", async () => {
		const process_launcher = new NodePythonAstProcessLauncher(spawn, spawnSync);
		const bridge = new PythonAstBridge({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			process_launcher,
			reporting_root: PROJECT_ROOT,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		const worker = new PythonAstWorker({
			arguments_list: bridge.worker_arguments(),
			options: bridge.worker_options(),
			persistent: true,
			io_timeout_ms: PYTHON_AST_WORKER_IO_TIMEOUT_MS,
			process_launcher: bridge._process_launcher,
		});
		const sources = new Map(Object.entries({ "unicode.py": "éééééééééé = first + second / third\n" }));
		let ast_names: string[] = [];
		try {
			const result = worker.batch_result("unicode-batch", sources);
			ast_names = [...result.asts.keys()];
		} finally {
			worker.close();
			await worker.wait_for_exit();
		}

		expect(ast_names).toEqual(["unicode.py"]);
	});

	test("bounds a stalled batch and observes worker process exit", async () => {
		const process_launcher = new NodePythonAstProcessLauncher(spawn, spawnSync);
		const bridge = new PythonAstBridge({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			process_launcher,
			reporting_root: PROJECT_ROOT,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		const worker = new PythonAstWorker({
			arguments_list: ["-c", "while True: pass"],
			options: bridge.worker_options(),
			persistent: true,
			io_timeout_ms: 20,
			process_launcher: bridge._process_launcher,
		});

		const sources = new Map(Object.entries({ "stalled.py": "value = 1\n" }));
		const failure_message = await Promise.resolve()
			.then(() => worker.batch_result("stalled-batch", sources))
			.then(
				() => "",
				(reason: unknown) => String(reason),
			);
		let exit_timeout: NodeJS.Timeout | undefined;
		let exit_observed = false;
		try {
			exit_observed = await Promise.race([
				worker.wait_for_exit().then(() => true),
				new Promise<boolean>((resolve) => {
					exit_timeout = setTimeout(() => resolve(false), 1000);
				}),
			]);
		} finally {
			if (exit_timeout !== undefined) {
				clearTimeout(exit_timeout);
			}
		}
		expect({
			failure_message,
			exit_observed,
			worker_id: worker.worker_id(),
			has_exited: worker.has_exited(),
		}).toEqual({
			failure_message: expect.stringContaining("Python AST worker response timed out."),
			exit_observed: true,
			worker_id: -1,
			has_exited: true,
		});
	});

	test("bounds stalled worker shutdown and observes process exit", async () => {
		const process_launcher = new NodePythonAstProcessLauncher(spawn, spawnSync);
		const bridge = new PythonAstBridge({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			process_launcher,
			reporting_root: PROJECT_ROOT,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		const worker = new PythonAstWorker({
			arguments_list: ["-c", "while True: pass"],
			options: bridge.worker_options(),
			persistent: true,
			io_timeout_ms: 20,
			process_launcher: bridge._process_launcher,
		});
		const sources = new Map(Object.entries({ "stalled.py": "value = 1\n" }));
		worker.start_batch("stalled-batch", sources);

		const failure_message = await Promise.resolve()
			.then(() => worker.close())
			.then(
				() => "",
				(reason: unknown) => String(reason),
			);
		let exit_timeout: NodeJS.Timeout | undefined;
		let exit_observed = false;
		try {
			exit_observed = await Promise.race([
				worker.wait_for_exit().then(() => true),
				new Promise<boolean>((resolve) => {
					exit_timeout = setTimeout(() => resolve(false), 1000);
				}),
			]);
		} finally {
			if (exit_timeout !== undefined) {
				clearTimeout(exit_timeout);
			}
		}
		expect({
			failure_message,
			exit_observed,
			worker_id: worker.worker_id(),
			has_exited: worker.has_exited(),
		}).toEqual({
			failure_message: expect.stringContaining("Python AST worker response timed out."),
			exit_observed: true,
			worker_id: -1,
			has_exited: true,
		});
	});

	test("preserves Python worker stderr in a failed batch", async () => {
		const process_launcher = new NodePythonAstProcessLauncher(spawn, spawnSync);
		const bridge = new PythonAstBridge({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			process_launcher,
			reporting_root: PROJECT_ROOT,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		const diagnostic = "sentinel Python parser failure";
		const script = `import sys\nsys.stderr.write(${JSON.stringify(diagnostic)})\nsys.stderr.flush()\n`;
		const worker = new PythonAstWorker({
			arguments_list: ["-c", script],
			options: bridge.worker_options(),
			persistent: true,
			io_timeout_ms: 1000,
			process_launcher: bridge._process_launcher,
		});

		const sources = new Map(Object.entries({ "failure.py": "value = 1\n" }));
		const failure_message = Promise.resolve()
			.then(() => worker.batch_result("stderr-failure", sources))
			.then(
				() => "",
				(error: unknown) => String(error),
			);
		const observed_failure = await failure_message;
		await worker.wait_for_exit();
		expect(observed_failure).toContain(diagnostic);
		expect(worker.worker_id()).toBe(-1);
	});

	test("preserves one-shot bridge stderr and exit details", () => {
		const process_launcher = new NodePythonAstProcessLauncher(spawn, spawnSync);
		const bridge = new PythonAstBridge({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			process_launcher,
			reporting_root: PROJECT_ROOT,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		const diagnostic = "one-shot parser failure";
		const script = `import sys\nsys.stderr.write(${JSON.stringify(diagnostic)})\nsys.exit(7)\n`;
		const worker = new PythonAstWorker({
			arguments_list: ["-c", script],
			options: bridge.worker_options(),
			persistent: false,
			io_timeout_ms: 1000,
			process_launcher: bridge._process_launcher,
		});

		const sources = new Map(Object.entries({ "failure.py": "value = 1\n" }));
		expect(() => worker.batch_result("one-shot-stderr", sources)).toThrow(`exit status 7; stderr: ${diagnostic}`);
		expect(worker.worker_id()).toBe(-1);
	});

	test("bounds a stalled one-shot bridge process", () => {
		const process_launcher = new NodePythonAstProcessLauncher(spawn, spawnSync);
		const bridge = new PythonAstBridge({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			process_launcher,
			reporting_root: PROJECT_ROOT,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		const worker = new PythonAstWorker({
			arguments_list: ["-c", "while True: pass"],
			options: bridge.worker_options(),
			persistent: false,
			io_timeout_ms: 20,
			process_launcher: bridge._process_launcher,
		});

		const sources = new Map(Object.entries({ "stalled.py": "value = 1\n" }));
		expect(() => worker.batch_result("one-shot-timeout", sources)).toThrow(/ETIMEDOUT|timed out/u);
		expect(worker.worker_id()).toBe(-1);
	});
});
