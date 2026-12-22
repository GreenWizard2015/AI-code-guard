import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PYTHON_AST_MISSING_SPLIT_BATCH_MESSAGE } from "src/core/python-ast/constants";
import { PythonAstData } from "src/core/python-ast/python_ast_data";
import { PythonAstWorkerRegistry } from "src/core/python-ast/python_ast_worker_registry";
import { LintStageTimer } from "src/lint_stage_timer";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { DisabledPythonAstProcessLauncher } from "tests/bridge/ts/core/disabled_python_ast_process_launcher";
import { PythonAstCacheConsumerFixture } from "tests/bridge/ts/core/python-ast-cache-consumer-fixture";
import { PythonAstWorkerLeaseFixture } from "tests/bridge/ts/core/python_ast_worker_lease_fixture";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

describe("Python AST parser lease lifecycle", () => {
	test("rejects parser completion after its owning lease closes", async () => {
		const lease_fixture = new PythonAstWorkerLeaseFixture("parser-release-error");
		const state = lease_fixture.state();
		const registry = new PythonAstWorkerRegistry(
			process,
			new DisabledPythonAstProcessLauncher(),
			new NodeCryptoAdapter(),
		);
		const session = registry.worker_session(state.arguments_list, state.options);
		const adapter_assembly = new ProjectContextAdapterAssembly();
		const cache = new PythonAstCacheConsumerFixture(
			new InMemoryFileIO(),
			new LintStageTimer(),
			adapter_assembly.adapters(),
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
			texts: ["value = 2\n"],
			files: [cache._file],
			repo_root: "",
			stage_timer: new LintStageTimer(),
			stage_prefix: "python-bridge",
		});
		try {
			await session.close();
		} finally {
			lease_fixture.cleanup();
		}
		expect(session.active()).toBe(false);
		expect(() => parser.complete_batch_ast(pending_batch)).toThrow(PYTHON_AST_MISSING_SPLIT_BATCH_MESSAGE);
	});

	test("cancels parser preparation when its owning lease closes", async () => {
		const lease_fixture = new PythonAstWorkerLeaseFixture("parser-release-cancel");
		const state = lease_fixture.state();
		const registry = new PythonAstWorkerRegistry(
			process,
			new DisabledPythonAstProcessLauncher(),
			new NodeCryptoAdapter(),
		);
		const session = registry.worker_session(state.arguments_list, state.options);
		const adapter_assembly = new ProjectContextAdapterAssembly();
		const cache = new PythonAstCacheConsumerFixture(
			new InMemoryFileIO(),
			new LintStageTimer(),
			adapter_assembly.adapters(),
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
			texts: ["value = 2\n"],
			files: [cache._file],
			repo_root: "",
			stage_timer: new LintStageTimer(),
			stage_prefix: "python-bridge",
		});
		let cancelled_batch_ids: string[] = [];
		try {
			await session.close();
			cancelled_batch_ids = state.worker.cancelled_batch_ids();
		} finally {
			lease_fixture.cleanup();
		}
		expect({ active: session.active(), cancelled_batch_ids }).toEqual({
			active: false,
			cancelled_batch_ids: [pending_batch],
		});
	});
});
