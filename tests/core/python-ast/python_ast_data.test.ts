import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonAstData } from "src/core/python-ast/python_ast_data";
import type { PythonBatchAstOptions } from "src/core/python-ast/types";
import { LintStageTimer } from "src/lint_stage_timer";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PythonAstBatchScenario } from "tests/bridge/ts/core/python_ast_batch_test_support";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";

describe("Python AST batch response validation", () => {
	test("maps a large named response without scanning earlier entries", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const scenario = new PythonAstBatchScenario(new InMemoryFileIO(), new LintStageTimer(), project_context_adapters);
		const parser = new PythonAstData(scenario.parser_options());
		const texts = Array.from({ length: 1000 }, (_, index) => `class Item${index}:\n    pass\n`);
		const parsed = parser.batch_ast(scenario.batch_options(texts));

		expect(parsed).toHaveLength(1000);
	});

	test("rejects an incomplete worker response without changing valid batch results", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const texts = ["class First:\n    pass\n", "class Second:\n    pass\n"];
		const complete_scenario = new PythonAstBatchScenario(
			new InMemoryFileIO(),
			new LintStageTimer(),
			project_context_adapters,
		);
		const complete_parser = new PythonAstData(complete_scenario.parser_options());
		const complete = complete_parser.batch_ast(complete_scenario.batch_options(texts));
		const incomplete_scenario = new PythonAstBatchScenario(
			new InMemoryFileIO(),
			new LintStageTimer(),
			project_context_adapters,
			"1",
		);
		const incomplete_parser = new PythonAstData(incomplete_scenario.parser_options());
		expect(complete).toHaveLength(2);
		expect(() => incomplete_parser.batch_ast(incomplete_scenario.batch_options(texts))).toThrow(
			"Python AST worker returned an incomplete batch.",
		);
	});

	test("records bridge timing stages from the worker response", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const scenario = new PythonAstBatchScenario(new InMemoryFileIO(), new LintStageTimer(), project_context_adapters);
		const parser = new PythonAstData(scenario.parser_options());
		const stage_timer = new LintStageTimer();
		const options = { ...scenario.batch_options(["class First:\n    pass\n"]), stage_timer };
		parser.batch_ast(options);

		expect(stage_timer.durations().map((stage) => stage.name)).toContain(
			"python-bridge.bridge-round-trip.python-ast-parse",
		);
		expect(stage_timer.durations().map((stage) => stage.name)).toContain(
			"python-bridge.bridge-round-trip.python-ast-build",
		);
	});

	test("records the blocking wait separately from the split bridge round trip", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const scenario = new PythonAstBatchScenario(new InMemoryFileIO(), new LintStageTimer(), project_context_adapters);
		const parser = new PythonAstData(scenario.parser_options());
		const stage_timer = new LintStageTimer();
		const options = { ...scenario.batch_options(["class First:\n    pass\n"]), stage_timer };
		const batch_id = parser.begin_batch_ast(options);
		parser.complete_batch_ast(batch_id);

		const stage_names = stage_timer.durations().map((stage) => stage.name);
		expect(stage_names).toContain("python-bridge.bridge-round-trip");
		expect(stage_names).toContain("python-bridge.bridge-round-trip.worker-wait");
	});

	test("rejects a stale single batch identifier", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const valid_scenario = new PythonAstBatchScenario(
			new InMemoryFileIO(),
			new LintStageTimer(),
			project_context_adapters,
		);
		const valid_parser = new PythonAstData(valid_scenario.parser_options());
		const scenario = new PythonAstBatchScenario(
			new InMemoryFileIO(),
			new LintStageTimer(),
			project_context_adapters,
			"",
			"stale-single-batch",
		);
		const parser = new PythonAstData(scenario.parser_options());
		const texts = ["class First:\n    pass\n", "class Second:\n    pass\n"];
		const parsed = valid_parser.batch_ast(valid_scenario.batch_options(texts));
		expect(parsed).toHaveLength(2);
		expect(() => parser.batch_ast(scenario.batch_options(texts))).toThrow(
			"Python AST worker returned an unexpected batch id.",
		);
	});

	test("rejects a stale split batch identifier", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const valid_scenario = new PythonAstBatchScenario(
			new InMemoryFileIO(),
			new LintStageTimer(),
			project_context_adapters,
		);
		const valid_parser = new PythonAstData(valid_scenario.parser_options());
		const scenario = new PythonAstBatchScenario(
			new InMemoryFileIO(),
			new LintStageTimer(),
			project_context_adapters,
			"",
			"stale-split-batch",
		);
		const parser = new PythonAstData(scenario.parser_options());
		const texts = ["class First:\n    pass\n", "class Second:\n    pass\n"];
		const batch_id = parser.begin_batch_ast(scenario.batch_options(texts));
		const parsed = valid_parser.batch_ast(valid_scenario.batch_options(texts));
		expect(parsed).toHaveLength(2);
		expect(() => parser.complete_batch_ast(batch_id)).toThrow("Python AST worker returned an unexpected batch id.");
	});

	test("cancels an abandoned split batch before parsing a retry", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const scenario = new PythonAstBatchScenario(new InMemoryFileIO(), new LintStageTimer(), project_context_adapters);
		const parser = new PythonAstData(scenario.parser_options());
		const options = scenario.batch_options(["class First:\n    pass\n"]);
		const abandoned_batch = parser.begin_batch_ast(options);
		parser.cancel_batch_ast(abandoned_batch);
		const retry_batch = parser.begin_batch_ast(options);
		const retry_results = parser.complete_batch_ast(retry_batch);

		expect({
			abandoned_batch_present: abandoned_batch.length > 0,
			retry_batch: retry_batch.length > 0,
			retry_results: retry_results.length,
		}).toEqual({
			abandoned_batch_present: true,
			retry_batch: true,
			retry_results: 1,
		});
	});

	test("reparses a source revision after a newer project snapshot replaces it", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const scenario = new PythonAstBatchScenario(new InMemoryFileIO(), new LintStageTimer(), project_context_adapters);
		const parser = new PythonAstData(scenario.parser_options());
		/** Responsibilities: _Python AST options_. **/
		const options = (text: string): PythonBatchAstOptions => ({
			...scenario.batch_options([text]),
			files: ["module.py"],
		});
		const first_revision_results = parser.batch_ast(options("class Item:\n    value = 1\n"));
		parser.batch_ast(options("class Item:\n    value = 2\n"));
		const restored_revision_results = parser.batch_ast(options("class Item:\n    value = 1\n"));
		const first_revision = first_revision_results.at(0);
		const restored_revision = restored_revision_results.at(0);

		expect(restored_revision).not.toBe(first_revision);
	});
});
