import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { PYTHON_AST_WORKER_IO_TIMEOUT_MS } from "src/core/python-ast/constants";
import { NodePythonAstProcessLauncher } from "src/core/python-ast/node_python_ast_process_launcher";
import { PythonAstBridge } from "src/core/python-ast/python_ast_bridge";
import { PythonAstWorker } from "src/core/python-ast/python_ast_worker.mjs";
import { PythonAstWorkerRegistry } from "src/core/python-ast/python_ast_worker_registry";
import { NodePathAdapter } from "src/node_path_adapter";
import type { PythonAstProcessLauncherContract } from "src/python_protocols";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { PythonAstWorkerRegistryLeaseFixture } from "tests/e2e/core/python-ast/python_ast_worker_registry_lease_fixture";
import { PythonAstWorkerVmScenario } from "tests/e2e/core/python-ast/python_ast_worker_vm_scenario";

/** Responsibilities: _Python AST worker behavior_. **/
describe("Python AST worker", () => {
	test("reuses one worker for named batches until explicit exit", () => {
		const process_launcher: PythonAstProcessLauncherContract = new NodePythonAstProcessLauncher(spawn, spawnSync);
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
		const first_sources = new Map(Object.entries({ first: "class First:\n    pass\n" }));
		const second_sources = new Map(Object.entries({ second: "def second():\n    pass\n" }));
		const first = worker.batch_result("batch-1", first_sources);
		const second = worker.batch_result("batch-2", second_sources);
		worker.close();

		expect({
			first_batch: first.batch_id,
			first_files: [...first.asts.keys()],
			second_batch: second.batch_id,
			second_files: [...second.asts.keys()],
		}).toEqual({
			first_batch: "batch-1",
			first_files: ["first"],
			second_batch: "batch-2",
			second_files: ["second"],
		});
	});

	test("shares a live bridge worker across Jest VM contexts", async () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const process_launcher = new NodePythonAstProcessLauncher(spawn, spawnSync);
		const node_runtime_adapter = project_context_adapters.node_runtime_adapter;
		const adapters = project_context_adapters;
		const bridge = new PythonAstBridge({
			node_runtime_adapter,
			process_launcher,
			reporting_root: PROJECT_ROOT,
			path_adapter: adapters.node_path_adapter,
			crypto_adapter: adapters.node_crypto_adapter,
			unique_token_adapter: adapters.unique_token_adapter,
		});
		const scenario = new PythonAstWorkerVmScenario();
		const result = await scenario.run(bridge, process_launcher, adapters.unique_token_adapter, node_runtime_adapter);
		expect({
			batch_id: result.batch_id,
			files: result.files,
			worker_shared: result.worker_shared,
		}).toEqual({
			batch_id: "separate-vm",
			files: ["second.py"],
			worker_shared: true,
		});
	});

	test("routes out-of-order split completions to the requesting parser", () => {
		const process_launcher: PythonAstProcessLauncherContract = new NodePythonAstProcessLauncher(spawn, spawnSync);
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
		const first_sources = new Map(Object.entries({ first: "class First:\n    pass\n" }));
		const second_sources = new Map(Object.entries({ second: "class Second:\n    pass\n" }));
		worker.start_batch("first", first_sources);
		worker.start_batch("second", second_sources);
		const second = worker.complete_batch("second");
		const first = worker.complete_batch("first");
		worker.close();

		expect({
			second: [second.batch_id, [...second.asts.keys()]],
			first: [first.batch_id, [...first.asts.keys()]],
		}).toEqual({
			second: ["second", ["second"]],
			first: ["first", ["first"]],
		});
	});

	test("routes concurrent large batches after both requests start before responses are collected", async () => {
		const process_launcher: PythonAstProcessLauncherContract = new NodePythonAstProcessLauncher(spawn, spawnSync);
		const bridge = new PythonAstBridge({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			process_launcher,
			reporting_root: PROJECT_ROOT,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		const registry = new PythonAstWorkerRegistry(new NodeRuntimeAdapter(), process_launcher, new NodeCryptoAdapter());
		const session = registry.worker_session([...bridge.worker_arguments(), randomUUID()], bridge.worker_options());
		const worker = session.worker();
		const first_source = `first_value = '${"a".repeat(80 * 1024)}'\n`;
		const second_source = `second_value = '${"b".repeat(80 * 1024)}'\n`;
		const first_batch = worker.batch("large-first", new Map([["first.py", first_source]]));
		const second_batch = worker.batch("large-second", new Map([["second.py", second_source]]));
		let observed: {
			first_batch_id: string;
			first_files: string[];
			second_batch_id: string;
			second_files: string[];
			both_sources_exceed_64_kib: boolean;
		} = {
			first_batch_id: "",
			first_files: [],
			second_batch_id: "",
			second_files: [],
			both_sources_exceed_64_kib: false,
		};

		try {
			first_batch.start();
			second_batch.start();
			const first_result = first_batch.complete();
			const second_result = second_batch.complete();
			observed = {
				first_batch_id: first_result.batch_id,
				first_files: [...first_result.asts.keys()],
				second_batch_id: second_result.batch_id,
				second_files: [...second_result.asts.keys()],
				both_sources_exceed_64_kib: [first_source, second_source].every(
					(source) => Buffer.byteLength(source) > 64 * 1024,
				),
			};
		} finally {
			await session.close();
		}
		expect(observed).toEqual({
			first_batch_id: "large-first",
			first_files: ["first.py"],
			second_batch_id: "large-second",
			second_files: ["second.py"],
			both_sources_exceed_64_kib: true,
		});
	}, 30000);

	test("reports a worker that exits before returning a batch", () => {
		const process_launcher: PythonAstProcessLauncherContract = new NodePythonAstProcessLauncher(spawn, spawnSync);
		const bridge = new PythonAstBridge({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			process_launcher,
			reporting_root: PROJECT_ROOT,
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		const worker = new PythonAstWorker({
			arguments_list: ["-c", "raise SystemExit(7)"],
			options: bridge.worker_options(),
			persistent: true,
			io_timeout_ms: 1000,
			process_launcher: bridge._process_launcher,
		});

		expect(() => worker.batch_result("failed", new Map<string, string>())).toThrow(
			"Python AST worker exited before returning a response.",
		);
		expect(worker.worker_id()).toBe(-1);
	});

	test("returns AST values under the submitted source names", () => {
		const process_launcher: PythonAstProcessLauncherContract = new NodePythonAstProcessLauncher(spawn, spawnSync);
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
		const sources = new Map(
			Object.entries({
				"first.py": "class First:\n    pass\n",
				"second.py": "def second():\n    pass\n",
			}),
		);
		const result = worker.batch_result("named-batch", sources);
		worker.close();

		expect([...result.asts.keys()]).toEqual(["first.py", "second.py"]);
	});

	test("emits owners for top-level and nested Python callables", () => {
		const process_launcher: PythonAstProcessLauncherContract = new NodePythonAstProcessLauncher(spawn, spawnSync);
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
		const source = [
			"def outer():",
			"    def inner():",
			"        return 1",
			"    return inner()",
			"",
			"class Service:",
			"    def run(self):",
			"        def local():",
			"            return 2",
			"        return local()",
		].join("\n");
		const sources = new Map(Object.entries({ "owners.py": source }));
		const result = worker.batch_result("callable-owners", sources);
		worker.close();
		const ast = result.asts.get("owners.py");

		let actual_functions: string[][] = [];
		if (ast !== undefined) {
			actual_functions = ast.source.functions.map((callable: { identity: { name: string; owner: string } }) => [
				callable.identity.name,
				callable.identity.owner,
			]);
		}
		const callable_owners = Object.fromEntries(actual_functions);
		expect({ count: actual_functions.length, owners: callable_owners }).toEqual({
			count: 3,
			owners: { outer: "", inner: "outer", local: "run" },
		});
	});

	test("reads responses larger than one worker chunk", () => {
		const process_launcher: PythonAstProcessLauncherContract = new NodePythonAstProcessLauncher(spawn, spawnSync);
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
		const source = `class Large:\n${"    value = 1\n".repeat(256)}`;
		const sources = new Map(Object.entries({ "large.py": source }));
		const result = worker.batch_result("large-batch", sources);
		worker.close();

		expect({
			files: [...result.asts.keys()],
			response_bytes: Buffer.byteLength(JSON.stringify(Object.fromEntries(result.asts))) > 64 * 1024,
		}).toEqual({ files: ["large.py"], response_bytes: true });
	});

	test("[local-process] keeps a differently configured worker usable after its peer closes", async () => {
		const process_launcher: PythonAstProcessLauncherContract = new NodePythonAstProcessLauncher(spawn, spawnSync);
		const fixture = new PythonAstWorkerRegistryLeaseFixture(
			process_launcher,
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			new NodeCryptoAdapter(),
			new NodeRuntimeAdapter(),
		);
		const ast_names = await fixture.ast_names_after_peer_close();
		expect(ast_names).toEqual(["second.py"]);
	});
});
