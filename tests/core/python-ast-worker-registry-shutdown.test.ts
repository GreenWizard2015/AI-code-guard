import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { PYTHON_AST_MISSING_SPLIT_BATCH_MESSAGE } from "src/core/python-ast/constants";
import { LintStageTimer } from "src/lint_stage_timer";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { DisabledPythonAstProcessLauncher } from "tests/bridge/ts/core/disabled_python_ast_process_launcher";
import { PythonAstCacheConsumerFixture } from "tests/bridge/ts/core/python-ast-cache-consumer-fixture";
import { PythonAstWorkerLeaseFixture } from "tests/bridge/ts/core/python_ast_worker_lease_fixture";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

describe("Python AST worker registry shutdown", () => {
	test("registry shutdown cancels a pending parser batch", async () => {
		const adapter_assembly = new ProjectContextAdapterAssembly();
		const project_context_adapters = adapter_assembly.adapters();
		const process_adapter = new NodeRuntimeAdapter();
		const fixture = new PythonAstWorkerLeaseFixture("registry-parser-release", process_adapter);
		const state = fixture.state();
		const registry = fixture.registry(new DisabledPythonAstProcessLauncher(), new NodeCryptoAdapter());
		const session = registry.worker_session(state.arguments_list, state.options);
		const cache = new PythonAstCacheConsumerFixture(
			new InMemoryFileIO(),
			new LintStageTimer(),
			project_context_adapters,
		);
		const parser = cache.parser(session.worker());
		const pending_batch = parser.begin_batch_ast({
			texts: ["value = 3\n"],
			files: [cache._file],
			repo_root: "",
			stage_timer: new LintStageTimer(),
			stage_prefix: "python-bridge",
		});
		await registry.close();
		const cancelled_batches = state.worker.cancelled_batch_ids();
		fixture.cleanup();

		expect(cancelled_batches).toContain(pending_batch);
	});

	test("rejects parser completion after registry shutdown", async () => {
		const adapter_assembly = new ProjectContextAdapterAssembly();
		const project_context_adapters = adapter_assembly.adapters();
		const process_adapter = new NodeRuntimeAdapter();
		const fixture = new PythonAstWorkerLeaseFixture("registry-parser-completion", process_adapter);
		const state = fixture.state();
		const registry = fixture.registry(new DisabledPythonAstProcessLauncher(), new NodeCryptoAdapter());
		const session = registry.worker_session(state.arguments_list, state.options);
		const cache = new PythonAstCacheConsumerFixture(
			new InMemoryFileIO(),
			new LintStageTimer(),
			project_context_adapters,
		);
		const parser = cache.parser(session.worker());
		const pending_batch = parser.begin_batch_ast({
			texts: ["value = 3\n"],
			files: [cache._file],
			repo_root: "",
			stage_timer: new LintStageTimer(),
			stage_prefix: "python-bridge",
		});
		await registry.close();
		const completion_result = await Promise.resolve()
			.then(() => parser.complete_batch_ast(pending_batch))
			.then(
				() => "",
				(error) => String(error),
			);
		fixture.cleanup();

		expect(completion_result).toBe(`Error: ${PYTHON_AST_MISSING_SPLIT_BATCH_MESSAGE}`);
	});

	test("waits for child exit after a worker close failure", async () => {
		const process_adapter = new NodeRuntimeAdapter();
		const fixture = new PythonAstWorkerLeaseFixture("shutdown-retry", process_adapter);
		const process_launcher = new DisabledPythonAstProcessLauncher();
		const registry = fixture.registry(process_launcher, new NodeCryptoAdapter());
		const shutdown_result = await fixture.deferred_shutdown(registry);
		fixture.cleanup();

		expect(shutdown_result).toEqual({
			close_error: "AggregateError: One or more Python AST workers failed to close.",
			settled_before_exit: false,
		});
	});

	test("continues closing later workers after one close failure", async () => {
		const process_adapter = new NodeRuntimeAdapter();
		const fixture = new PythonAstWorkerLeaseFixture("shutdown-continuation", process_adapter);
		const process_launcher = new DisabledPythonAstProcessLauncher();
		const registry = fixture.registry(process_launcher, new NodeCryptoAdapter());
		const shutdown_result = await fixture.shutdown_after_failure(registry);
		fixture.cleanup();

		expect(shutdown_result).toEqual({
			shutdown_error: "AggregateError: One or more Python AST workers failed to close.",
			later_worker_closed: true,
		});
	});

	test("retains a failed worker for a later shutdown retry", async () => {
		const process_adapter = new NodeRuntimeAdapter();
		const fixture = new PythonAstWorkerLeaseFixture("shutdown-retry", process_adapter);
		const state = fixture.state();
		const process_launcher = new DisabledPythonAstProcessLauncher();
		const registry = fixture.registry(process_launcher, new NodeCryptoAdapter());
		state.worker.fail_close_times(1);
		const first_shutdown = registry.close();
		await first_shutdown.then(
			() => "",
			(error) => String(error),
		);
		const retained_after_failure = state.registry_entries.has(state.key);
		await registry.close();
		const removed_after_retry = !state.registry_entries.has(state.key);
		fixture.cleanup();

		expect({ retained_after_failure, removed_after_retry }).toEqual({
			retained_after_failure: true,
			removed_after_retry: true,
		});
	});
});
