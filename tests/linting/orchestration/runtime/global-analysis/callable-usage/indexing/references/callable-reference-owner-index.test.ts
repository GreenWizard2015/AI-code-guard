import { describe, expect, test } from "@jest/globals";
import { SourceReferenceIndex } from "src/core/source_reference_index";
import { MethodFileIndex } from "src/linting/orchestration/runtime/global-analysis/callable-usage/indexing/method_file_index";
import { CallableUsageReferences } from "src/linting/orchestration/runtime/global-analysis/callable-usage/indexing/references/callable_usage_references";
import { OwnerReferenceIndex } from "src/linting/orchestration/runtime/global-analysis/callable-usage/ownership/owner_reference_index";
import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { CallableReferenceMatcherScenario } from "tests/linting/orchestration/runtime/global-analysis/callable-usage/indexing/callable_reference_matcher_scenario";
import { CallableReferenceReplacementScenario } from "tests/linting/orchestration/runtime/global-analysis/callable-usage/indexing/callable_reference_replacement_scenario";
import { CallableOwnerReferenceScenario } from "tests/linting/orchestration/runtime/global-analysis/callable-usage/indexing/references/callable-owner-reference-scenario";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

describe("callable owner reference index", () => {
	test("returns matching usage without scanning unrelated owner references", () => {
		const calls = Array.from({ length: 1_000 }, (_, index) => `worker.unrelated_${index}();`);
		const source_lines = ["class Worker { target() {} }", "declare const worker: Worker;", ...calls];
		source_lines.push("worker.target();");
		const source_text = source_lines.join("\n");
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_options = ast_file_fixture.options("worker.ts", source_text);
		const ast_file = new TypeScriptAstFile("worker.ts", source_text, ast_options);
		const normalized = ast_file.normalized();
		const scenario = new CallableReferenceMatcherScenario();
		const usage_files = scenario.files_using_target(normalized);

		expect(usage_files).toEqual(new Set(["worker.ts"]));
		expect(scenario.unrelated_reference_visits()).toBe(0);
	});

	test("preserves owner bucket order", () => {
		const references = new CallableUsageReferences(
			new SourceReferenceIndex<string>(),
			new OwnerReferenceIndex(),
			new MethodFileIndex(),
		);
		const scenario = new CallableOwnerReferenceScenario();
		const state = scenario.target_references(references);

		expect({
			owner_found: state.owner_found(),
			first_reference_line: state.first_reference_line(),
			second_reference_line: state.second_reference_line(),
			third_reference_line: state.third_reference_line(),
		}).toEqual({
			owner_found: true,
			first_reference_line: 1,
			second_reference_line: 3,
			third_reference_line: 2,
		});
	});

	test("preserves duplicate owner references", () => {
		const references = new CallableUsageReferences(
			new SourceReferenceIndex<string>(),
			new OwnerReferenceIndex(),
			new MethodFileIndex(),
		);
		const scenario = new CallableOwnerReferenceScenario();
		const state = scenario.target_references(references);

		expect({ owner_found: state.owner_found(), reference_count: state.reference_count() }).toEqual({
			owner_found: true,
			reference_count: 3,
		});
	});

	test("preserves the first target identity in owner reference records", () => {
		const references = new CallableUsageReferences(
			new SourceReferenceIndex<string>(),
			new OwnerReferenceIndex(),
			new MethodFileIndex(),
		);
		const scenario = new CallableOwnerReferenceScenario();
		scenario.target_references(references);
		const snapshot = references.snapshot(new Set());
		const target_owners = snapshot.method_owner_references.get("target");
		let target_a_count = 0;
		if (target_owners !== undefined) {
			const owner_references = target_owners.get("Worker");
			if (owner_references !== undefined) {
				target_a_count = owner_references.filter(
					(reference) => reference.reference.target_file === "target-a.ts",
				).length;
			}
		}
		expect(target_a_count).toBe(2);
	});

	test("preserves the second target identity in owner reference records", () => {
		const references = new CallableUsageReferences(
			new SourceReferenceIndex<string>(),
			new OwnerReferenceIndex(),
			new MethodFileIndex(),
		);
		const scenario = new CallableOwnerReferenceScenario();
		scenario.target_references(references);
		const snapshot = references.snapshot(new Set());
		const target_owners = snapshot.method_owner_references.get("target");
		let target_b_count = 0;
		if (target_owners !== undefined) {
			const owner_references = target_owners.get("Worker");
			if (owner_references !== undefined) {
				target_b_count = owner_references.filter(
					(reference) => reference.reference.target_file === "target-b.ts",
				).length;
			}
		}
		expect(target_b_count).toBe(1);
	});

	test("replaces owner buckets when a file AST changes", () => {
		const references = new CallableUsageReferences(
			new SourceReferenceIndex<string>(),
			new OwnerReferenceIndex(),
			new MethodFileIndex(),
		);
		const scenario = new CallableReferenceReplacementScenario(references);
		scenario.append_source("old_call");
		scenario.append_source("new_call");

		expect({
			old_count: scenario.reference_count("old_call"),
			new_count: scenario.reference_count("new_call"),
		}).toEqual({
			old_count: 0,
			new_count: 1,
		});
	});
});
