import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { PythonAstWorkerRegistry } from "src/core/python-ast/python_ast_worker_registry";
import { DisabledPythonAstProcessLauncher } from "tests/bridge/ts/core/disabled_python_ast_process_launcher";
import { PythonAstWorkerLeaseFixture } from "tests/bridge/ts/core/python_ast_worker_lease_fixture";

describe("Python AST worker lease lifecycle", () => {
	test("reclaims a pending batch when its lease closes", async () => {
		const process_adapter = new NodeRuntimeAdapter();
		const fixture = new PythonAstWorkerLeaseFixture("pending-release", process_adapter);
		const state = fixture.state();
		const process_launcher = new DisabledPythonAstProcessLauncher();
		const registry = new PythonAstWorkerRegistry(process_adapter, process_launcher, new NodeCryptoAdapter());
		const session = registry.worker_session(state.arguments_list, state.options);
		const worker = session.worker();
		const batch = worker.batch("pending", new Map([["module.py", "value = 1\n"]]));
		batch.start();
		await session.close();
		const cancelled_batches = state.worker.cancelled_batch_ids();
		fixture.cleanup();

		expect(cancelled_batches).toEqual(["pending"]);
	});

	test("waits for actual child exit before lease close completes", async () => {
		const process_adapter = new NodeRuntimeAdapter();
		const fixture = new PythonAstWorkerLeaseFixture("delayed-exit", process_adapter);
		const state = fixture.state();
		state.worker.defer_exit();
		const close_requested = state.worker.wait_for_close_request();
		const process_launcher = new DisabledPythonAstProcessLauncher();
		const registry = new PythonAstWorkerRegistry(process_adapter, process_launcher, new NodeCryptoAdapter());
		const session = registry.worker_session(state.arguments_list, state.options);
		const close_completion = session.close();
		const settled_before_exit = await Promise.race([
			close_completion.then(
				() => true,
				() => true,
			),
			close_requested.then(() => false),
		]);
		state.worker.complete_exit();
		await close_completion;
		fixture.cleanup();

		expect({
			settled_before_exit,
			exit_requested: state.worker.exit_requested(),
			exited: state.worker.has_exited(),
		}).toEqual({
			settled_before_exit: false,
			exit_requested: true,
			exited: true,
		});
	});
});
