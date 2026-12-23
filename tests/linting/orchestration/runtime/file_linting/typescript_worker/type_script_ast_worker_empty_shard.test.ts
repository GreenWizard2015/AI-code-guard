import { describe, expect, test } from "@jest/globals";
import { NodeWorkerRuntimeAdapter } from "src/linting/orchestration/runtime/file_linting/node_worker_runtime_adapter";
import { TypeScriptWorkerEntry } from "src/linting/orchestration/runtime/file_linting/type_script_worker_entry";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { TypeScriptWorkerEntryScenario } from "tests/linting/orchestration/runtime/file_linting/typescript_worker/type_script_worker_entry_scenario";

describe("TypeScript AST worker empty shard", () => {
	test("reports an empty parse shard", () => {
		const scenario = new TypeScriptWorkerEntryScenario();
		const adapter_set = new TypeScriptAstAdapters();
		const ast_adapters = adapter_set.dependencies();
		const source_files = ast_adapters.compiler.source_files;
		const valid_result = scenario.empty_shard_result(
			(input) => new TypeScriptWorkerEntry(input, source_files, new NodeWorkerRuntimeAdapter()),
		);
		expect(valid_result).toBe(true);
	});

	test("records a queue timer", () => {
		const scenario = new TypeScriptWorkerEntryScenario();
		const adapter_set = new TypeScriptAstAdapters();
		const ast_adapters = adapter_set.dependencies();
		const source_files = ast_adapters.compiler.source_files;
		const timer_recorded = scenario.empty_shard_timer(
			"typescript.worker.shard.empty.queue",
			(input) => new TypeScriptWorkerEntry(input, source_files, new NodeWorkerRuntimeAdapter()),
		);
		expect(timer_recorded).toBe(true);
	});

	test("records a parse timer", () => {
		const scenario = new TypeScriptWorkerEntryScenario();
		const adapter_set = new TypeScriptAstAdapters();
		const ast_adapters = adapter_set.dependencies();
		const source_files = ast_adapters.compiler.source_files;
		const timer_recorded = scenario.empty_shard_timer(
			"typescript.worker.shard.empty.parse",
			(input) => new TypeScriptWorkerEntry(input, source_files, new NodeWorkerRuntimeAdapter()),
		);
		expect(timer_recorded).toBe(true);
	});

	test("records a completion timer", () => {
		const scenario = new TypeScriptWorkerEntryScenario();
		const adapter_set = new TypeScriptAstAdapters();
		const ast_adapters = adapter_set.dependencies();
		const source_files = ast_adapters.compiler.source_files;
		const timer_recorded = scenario.empty_shard_timer(
			"typescript.worker.shard.empty.completion",
			(input) => new TypeScriptWorkerEntry(input, source_files, new NodeWorkerRuntimeAdapter()),
		);
		expect(timer_recorded).toBe(true);
	});
});
