import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { PYTHON_AST_WORKER_INACTIVE_LEASE_MESSAGE } from "src/core/python-ast/constants";
import { DisabledPythonAstProcessLauncher } from "tests/bridge/ts/core/disabled_python_ast_process_launcher";
import { PythonAstWorkerLeaseFixture } from "tests/bridge/ts/core/python_ast_worker_lease_fixture";

describe("Python worker registry leases", () => {
	test("closes registered workers when the registry shuts down", async () => {
		const process_adapter = new NodeRuntimeAdapter();
		const fixture = new PythonAstWorkerLeaseFixture("registry-close", process_adapter);
		const state = fixture.state();
		const registry = fixture.registry(new DisabledPythonAstProcessLauncher(), new NodeCryptoAdapter());
		const session = registry.worker_session(state.arguments_list, state.options);
		const worker = session.worker();
		const batch = worker.batch("registry-close", new Map([["worker.py", "value = 1\n"]])).result();
		const inactive_batch = worker.batch("after-registry-close", new Map());

		registry.close();
		await session.close();
		fixture.cleanup();
		expect([...batch.asts.keys()]).toEqual(["worker.py"]);
		expect(() => inactive_batch.result()).toThrow(PYTHON_AST_WORKER_INACTIVE_LEASE_MESSAGE);
	});

	test("gives shared leases distinct capabilities", async () => {
		const process_adapter = new NodeRuntimeAdapter();
		const fixture = new PythonAstWorkerLeaseFixture("shared-capabilities", process_adapter);
		const state = fixture.state();
		const registry = fixture.registry(new DisabledPythonAstProcessLauncher(), new NodeCryptoAdapter());
		const first = registry.worker_session(state.arguments_list, state.options);
		const shared = registry.worker_session(state.arguments_list, state.options);
		const distinct = first.worker() !== shared.worker();
		await first.close();
		await shared.close();
		fixture.cleanup();

		expect(distinct).toBe(true);
	});

	test("keeps the worker usable through the remaining lease", async () => {
		const process_adapter = new NodeRuntimeAdapter();
		const fixture = new PythonAstWorkerLeaseFixture("remaining-lease", process_adapter);
		const state = fixture.state();
		const registry = fixture.registry(new DisabledPythonAstProcessLauncher(), new NodeCryptoAdapter());
		const first = registry.worker_session(state.arguments_list, state.options);
		const shared = registry.worker_session(state.arguments_list, state.options);
		const first_result = first
			.worker()
			.batch("lease-first", new Map([["first.py", "value = 1\n"]]))
			.result();
		await first.close();
		const shared_result = shared
			.worker()
			.batch("lease-second", new Map([["second.py", "value = 2\n"]]))
			.result();
		await shared.close();
		fixture.cleanup();

		expect([...first_result.asts.keys()]).toEqual(["first.py"]);
		expect([...shared_result.asts.keys()]).toEqual(["second.py"]);
	});

	test("isolates sessions with different process configurations", async () => {
		const process_adapter = new NodeRuntimeAdapter();
		const fixture = new PythonAstWorkerLeaseFixture("process-configurations", process_adapter);
		const state = fixture.state();
		const registry = fixture.registry(new DisabledPythonAstProcessLauncher(), new NodeCryptoAdapter());
		const second_options = { ...state.options, cwd: `${process.cwd()}/src` };
		const workers_are_distinct = await fixture.distinct_workers_for_options(registry, second_options);

		expect(workers_are_distinct).toBe(true);
	});
});
