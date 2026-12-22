import { describe, expect, test } from "@jest/globals";
import { AstModel } from "src/core/ast_model";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PYTHON_AST_MISSING_SPLIT_BATCH_MESSAGE } from "src/core/python-ast/constants";
import { PythonAstData } from "src/core/python-ast/python_ast_data";
import { PythonAstWorkerRegistry } from "src/core/python-ast/python_ast_worker_registry";
import { LintStageTimer } from "src/lint_stage_timer";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { DisabledPythonAstProcessLauncher } from "tests/bridge/ts/core/disabled_python_ast_process_launcher";
import { PythonAstCacheConsumerFixture } from "tests/bridge/ts/core/python-ast-cache-consumer-fixture";
import { PythonCacheWorker } from "tests/bridge/ts/core/python-cache-worker";
import { PythonAstWorkerLeaseFixture } from "tests/bridge/ts/core/python_ast_worker_lease_fixture";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

describe("Python AST worker registry shutdown", () => {
	test("registry shutdown cancels a pending parser batch", async () => {
		const adapter_assembly = new ProjectContextAdapterAssembly();
		const project_context_adapters = adapter_assembly.adapters();
		const fixture = new PythonAstWorkerLeaseFixture("registry-parser-release");
		const state = fixture.state();
		const registry = new PythonAstWorkerRegistry(
			process,
			new DisabledPythonAstProcessLauncher(),
			new NodeCryptoAdapter(),
		);
		const session = registry.worker_session(state.arguments_list, state.options);
		const cache = new PythonAstCacheConsumerFixture(
			new InMemoryFileIO(),
			new LintStageTimer(),
			project_context_adapters,
		);
		const parser = new PythonAstData({
			worker: session.worker(),
			analysis_identity: cache._project._identity,
			default_stage_timer: new LintStageTimer(),
			split_batch_enabled: true,
			file_io: cache._project._file_io,
			cache_enabled: false,
			path_adapter: cache._project._path_adapter,
			crypto_adapter: cache._project._crypto_adapter,
			unique_token_adapter: cache._project._unique_token_adapter,
		});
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
		const fixture = new PythonAstWorkerLeaseFixture("registry-parser-completion");
		const state = fixture.state();
		const registry = new PythonAstWorkerRegistry(
			process,
			new DisabledPythonAstProcessLauncher(),
			new NodeCryptoAdapter(),
		);
		const session = registry.worker_session(state.arguments_list, state.options);
		const cache = new PythonAstCacheConsumerFixture(
			new InMemoryFileIO(),
			new LintStageTimer(),
			project_context_adapters,
		);
		const parser = new PythonAstData({
			worker: session.worker(),
			analysis_identity: cache._project._identity,
			default_stage_timer: new LintStageTimer(),
			split_batch_enabled: true,
			file_io: cache._project._file_io,
			cache_enabled: false,
			path_adapter: cache._project._path_adapter,
			crypto_adapter: cache._project._crypto_adapter,
			unique_token_adapter: cache._project._unique_token_adapter,
		});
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
		const fixture = new PythonAstWorkerLeaseFixture("shutdown-retry");
		const state = fixture.state();
		const process_launcher = new DisabledPythonAstProcessLauncher();
		const registry = new PythonAstWorkerRegistry(process, process_launcher, new NodeCryptoAdapter());
		state.worker.fail_close_times(1);
		state.worker.defer_exit();
		const close_requested = state.worker.wait_for_close_request();
		const shutdown_completion = registry.close();
		const close_completion = shutdown_completion.then(
			() => "",
			(error) => String(error),
		);
		const settled_before_exit = await Promise.race([
			close_completion.then(
				() => true,
				() => true,
			),
			close_requested.then(() => false),
		]);
		state.worker.complete_exit();
		const first_close_error = await close_completion;
		fixture.cleanup();

		expect({ first_close_error, settled_before_exit }).toEqual({
			first_close_error: "AggregateError: One or more Python AST workers failed to close.",
			settled_before_exit: false,
		});
	});

	test("continues closing later workers after one close failure", async () => {
		const fixture = new PythonAstWorkerLeaseFixture("shutdown-continuation");
		const state = fixture.state();
		const process_launcher = new DisabledPythonAstProcessLauncher();
		const registry = new PythonAstWorkerRegistry(process, process_launcher, new NodeCryptoAdapter());
		const model = new AstModel("python");
		const empty_ast = model.empty_ast_file();
		const later_worker = new PythonCacheWorker(empty_ast);
		state.registry_entries.set("later-worker", { worker: later_worker, leases: new Set<string>() });
		state.worker.fail_close_times(1);
		const shutdown = registry.close();
		const shutdown_error = await shutdown.then(
			() => "",
			(error) => String(error),
		);
		const later_worker_closed = later_worker.close_call_count() === 1;
		fixture.cleanup();

		expect({ shutdown_error, later_worker_closed }).toEqual({
			shutdown_error: "AggregateError: One or more Python AST workers failed to close.",
			later_worker_closed: true,
		});
	});

	test("retains a failed worker for a later shutdown retry", async () => {
		const fixture = new PythonAstWorkerLeaseFixture("shutdown-retry");
		const state = fixture.state();
		const process_launcher = new DisabledPythonAstProcessLauncher();
		const registry = new PythonAstWorkerRegistry(process, process_launcher, new NodeCryptoAdapter());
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
