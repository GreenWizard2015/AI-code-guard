import { describe, expect, test } from "@jest/globals";
import { NodeWorkerRuntimeAdapter } from "src/linting/orchestration/runtime/file_linting/node_worker_runtime_adapter";
import { TypeScriptWorkerEntry } from "src/linting/orchestration/runtime/file_linting/type_script_worker_entry";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import type { TypeScriptWorkerSourceFileAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import { TypeScriptWorkerEntryScenario } from "tests/linting/orchestration/runtime/file_linting/typescript_worker/type_script_worker_entry_scenario";

describe("TypeScript AST worker assigned source", () => {
	test("reports parsed files and no violations", () => {
		const scenario = new TypeScriptWorkerEntryScenario();
		const adapter_set = new TypeScriptAstAdapters();
		const ast_adapters = adapter_set.dependencies();
		const source_files = ast_adapters.compiler.source_files;
		const valid_result = scenario.assigned_source_result(
			(input) =>
				new TypeScriptWorkerEntry(input, source_files, new NodeWorkerRuntimeAdapter()),
		);
		expect(valid_result).toBe(true);
	});

	test("records a queue timer", () => {
		const scenario = new TypeScriptWorkerEntryScenario();
		const adapter_set = new TypeScriptAstAdapters();
		const ast_adapters = adapter_set.dependencies();
		const source_files = ast_adapters.compiler.source_files;
		const timer_recorded = scenario.assigned_source_timer(
			"typescript.worker.shard./virtual/project/first.ts.queue",
			(input) => new TypeScriptWorkerEntry(input, source_files, new NodeWorkerRuntimeAdapter()),
		);
		expect(timer_recorded).toBe(true);
	});

	test("records a parse timer", () => {
		const scenario = new TypeScriptWorkerEntryScenario();
		const adapter_set = new TypeScriptAstAdapters();
		const ast_adapters = adapter_set.dependencies();
		const source_files = ast_adapters.compiler.source_files;
		const timer_recorded = scenario.assigned_source_timer(
			"typescript.worker.shard./virtual/project/first.ts.parse",
			(input) => new TypeScriptWorkerEntry(input, source_files, new NodeWorkerRuntimeAdapter()),
		);
		expect(timer_recorded).toBe(true);
	});

	test("records a completion timer", () => {
		const scenario = new TypeScriptWorkerEntryScenario();
		const adapter_set = new TypeScriptAstAdapters();
		const ast_adapters = adapter_set.dependencies();
		const source_files = ast_adapters.compiler.source_files;
		const timer_recorded = scenario.assigned_source_timer(
			"typescript.worker.shard./virtual/project/first.ts.completion",
			(input) => new TypeScriptWorkerEntry(input, source_files, new NodeWorkerRuntimeAdapter()),
		);
		expect(timer_recorded).toBe(true);
	});

	test("preserves Error message and stack from the source adapter", () => {
		const scenario = new TypeScriptWorkerEntryScenario();
		const adapter_set = new TypeScriptAstAdapters();
		const compiler_source_files = adapter_set.dependencies().compiler.source_files;
		const source_files: TypeScriptWorkerSourceFileAdapterProtocol = {
			source_file: (file_name, text, set_parent_nodes, kind) =>
				compiler_source_files.source_file(file_name, text, set_parent_nodes, kind),
			worker_source_file: () => ({
				status: "failure",
				name: "Error",
				message: "source parsing failed",
				stack: "Error: source parsing failed",
			}),
		};
		const output = scenario.failure_result(
			(input) => new TypeScriptWorkerEntry(input, source_files, new NodeWorkerRuntimeAdapter()),
		);
		expect({
			ok: output.ok,
			error: output.error,
			stack_includes_source_error: output.stack.includes("Error: source parsing failed"),
		}).toEqual({
			ok: false,
			error: "TypeScript worker execution failed.",
			stack_includes_source_error: true,
		});
	});

	test("retains a primitive-style source failure message", () => {
		const scenario = new TypeScriptWorkerEntryScenario();
		const adapter_set = new TypeScriptAstAdapters();
		const compiler_source_files = adapter_set.dependencies().compiler.source_files;
		const source_files: TypeScriptWorkerSourceFileAdapterProtocol = {
			source_file: (file_name, text, set_parent_nodes, kind) =>
				compiler_source_files.source_file(file_name, text, set_parent_nodes, kind),
			worker_source_file: () => ({
				status: "failure",
				name: "Error",
				message: "source parsing failed",
				stack: "",
			}),
		};
		const output = scenario.failure_result(
			(input) => new TypeScriptWorkerEntry(input, source_files, new NodeWorkerRuntimeAdapter()),
		);
		expect({
			ok: output.ok,
			error: output.error,
			stack_includes_source_error: output.stack.includes("source parsing failed"),
		}).toEqual({
			ok: false,
			error: "TypeScript worker execution failed.",
			stack_includes_source_error: true,
		});
	});
});
