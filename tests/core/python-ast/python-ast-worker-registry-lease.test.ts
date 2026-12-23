import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PYTHON_AST_WORKER_INACTIVE_LEASE_MESSAGE } from "src/core/python-ast/constants";
import { PythonAstWorkerRegistry } from "src/core/python-ast/python_ast_worker_registry";
import { DisabledPythonAstProcessLauncher } from "tests/bridge/ts/core/disabled_python_ast_process_launcher";
import { PythonAstWorkerLeaseFixture } from "tests/bridge/ts/core/python_ast_worker_lease_fixture";

describe("Python worker registry leases", () => {
	test("closes registered workers when the registry shuts down", async () => {
		const fixture = new PythonAstWorkerLeaseFixture("registry-close");
		const state = fixture.state();
		const registry = new PythonAstWorkerRegistry(
			process,
			new DisabledPythonAstProcessLauncher(),
			new NodeCryptoAdapter(),
		);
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
		const fixture = new PythonAstWorkerLeaseFixture("shared-capabilities");
		const state = fixture.state();
		const registry = new PythonAstWorkerRegistry(
			process,
			new DisabledPythonAstProcessLauncher(),
			new NodeCryptoAdapter(),
		);
		const first = registry.worker_session(state.arguments_list, state.options);
		const shared = registry.worker_session(state.arguments_list, state.options);
		const distinct = first.worker() !== shared.worker();
		await first.close();
		await shared.close();
		fixture.cleanup();

		expect(distinct).toBe(true);
	});

	test("keeps the worker usable through the remaining lease", async () => {
		const fixture = new PythonAstWorkerLeaseFixture("remaining-lease");
		const state = fixture.state();
		const registry = new PythonAstWorkerRegistry(
			process,
			new DisabledPythonAstProcessLauncher(),
			new NodeCryptoAdapter(),
		);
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
		const fixture = new PythonAstWorkerLeaseFixture("process-configurations");
		const state = fixture.state();
		const registry = new PythonAstWorkerRegistry(
			process,
			new DisabledPythonAstProcessLauncher(),
			new NodeCryptoAdapter(),
		);
		const first_options = state.options;
		const second_options = { ...state.options, cwd: `${process.cwd()}/src` };
		const first = registry.worker_session(state.arguments_list, first_options);
		const second = registry.worker_session(state.arguments_list, second_options);
		const first_worker = first.worker();
		const second_worker = second.worker();
		const workers_are_distinct = first_worker !== second_worker;
		await first.close();
		await second.close();
		fixture.cleanup();

		expect(workers_are_distinct).toBe(true);
	});
});
