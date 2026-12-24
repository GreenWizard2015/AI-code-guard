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

describe("Python AST parser lease lifecycle", () => {
	test("rejects parser completion after its owning lease closes", async () => {
		const process_adapter = new NodeRuntimeAdapter();
		const lease_fixture = new PythonAstWorkerLeaseFixture("parser-release-error", process_adapter);
		const state = lease_fixture.state();
		const registry = lease_fixture.registry(new DisabledPythonAstProcessLauncher(), new NodeCryptoAdapter());
		const session = registry.worker_session(state.arguments_list, state.options);
		const adapter_assembly = new ProjectContextAdapterAssembly();
		const cache = new PythonAstCacheConsumerFixture(
			new InMemoryFileIO(),
			new LintStageTimer(),
			adapter_assembly.adapters(),
		);
		const parser = cache.parser(session.worker());
		const pending_batch = parser.begin_batch_ast({
			texts: ["value = 2\n"],
			files: [cache._file],
			repo_root: "",
			stage_timer: new LintStageTimer(),
			stage_prefix: "python-bridge",
		});
		await lease_fixture.close_session(session, state.worker);
		expect(session.active()).toBe(false);
		expect(() => parser.complete_batch_ast(pending_batch)).toThrow(PYTHON_AST_MISSING_SPLIT_BATCH_MESSAGE);
	});

	test("cancels parser preparation when its owning lease closes", async () => {
		const process_adapter = new NodeRuntimeAdapter();
		const lease_fixture = new PythonAstWorkerLeaseFixture("parser-release-cancel", process_adapter);
		const state = lease_fixture.state();
		const registry = lease_fixture.registry(new DisabledPythonAstProcessLauncher(), new NodeCryptoAdapter());
		const session = registry.worker_session(state.arguments_list, state.options);
		const adapter_assembly = new ProjectContextAdapterAssembly();
		const cache = new PythonAstCacheConsumerFixture(
			new InMemoryFileIO(),
			new LintStageTimer(),
			adapter_assembly.adapters(),
		);
		const parser = cache.parser(session.worker());
		const pending_batch = parser.begin_batch_ast({
			texts: ["value = 2\n"],
			files: [cache._file],
			repo_root: "",
			stage_timer: new LintStageTimer(),
			stage_prefix: "python-bridge",
		});
		const cancelled_batch_ids = await lease_fixture.close_session(session, state.worker);
		expect({ active: session.active(), cancelled_batch_ids }).toEqual({
			active: false,
			cancelled_batch_ids: [pending_batch],
		});
	});
});
