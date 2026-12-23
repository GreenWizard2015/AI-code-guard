import { describe, expect, test } from "@jest/globals";
import { SourceReferenceIndex } from "src/core/source_reference_index";
import { MethodFileIndex } from "src/linting/orchestration/runtime/global-analysis/callable-usage/indexing/method_file_index";
import { CallableFileReferences } from "src/linting/orchestration/runtime/global-analysis/callable-usage/indexing/references/callable_file_references";
import { CallableUsageReferences } from "src/linting/orchestration/runtime/global-analysis/callable-usage/indexing/references/callable_usage_references";
import { OwnerReferenceIndex } from "src/linting/orchestration/runtime/global-analysis/callable-usage/ownership/owner_reference_index";
import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { CallableMethodSearchScenario } from "tests/linting/orchestration/runtime/global-analysis/callable-usage/protocol_method_search_scenario";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

describe("callable contract import lookup", () => {
	test("keeps protocol candidate lookup stable as unrelated files are added", () => {
		const scenario = new CallableMethodSearchScenario();
		const small_inventory = scenario.search(0);
		const large_inventory = scenario.search(24);
		const source = "declare const service: RunnerContract; service.run();";
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const options = fixture.options("consumer.ts", source);
		const ast_file = new TypeScriptAstFile("consumer.ts", source, options);
		const parsed_ast = ast_file.normalized();
		const references = new CallableUsageReferences(
			new SourceReferenceIndex<string>(),
			new OwnerReferenceIndex(),
			new MethodFileIndex(),
		);
		references.append_file({
			file: "consumer.ts",
			absolute_file: "/project/consumer.ts",
			imports: new Set(),
			ast: parsed_ast,
			reference_aliases: [],
		});
		const reference_snapshot = references.snapshot(new Set(["RunnerContract"]));
		const protocol_candidates = reference_snapshot.contract_method_files.get("run") ?? [];
		expect({
			small_matched_files: small_inventory.matched_files,
			large_matched_files: large_inventory.matched_files,
			small_candidate_files: small_inventory.indexed_candidate_files,
			large_candidate_files: large_inventory.indexed_candidate_files,
			excludes_test_consumer: !large_inventory.matched_files.has(large_inventory.test_only_file),
			protocol_files: protocol_candidates.map((file) => file.file),
		}).toEqual({
			small_matched_files: new Set(["consumer.ts"]),
			large_matched_files: new Set(["consumer.ts"]),
			small_candidate_files: new Set(["consumer.ts", "consumer.test.ts"]),
			large_candidate_files: new Set(["consumer.ts", "consumer.test.ts"]),
			excludes_test_consumer: true,
			protocol_files: ["consumer.ts"],
		});
	});

	test("indexes a parsed consumer file", () => {
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const options = fixture.options("consumer.ts", "declare const service: RunnerContract; service.run();");
		const ast_file = new TypeScriptAstFile(
			"consumer.ts",
			"declare const service: RunnerContract; service.run();",
			options,
		);
		const ast = ast_file.normalized();
		const references = new CallableUsageReferences(
			new SourceReferenceIndex<string>(),
			new OwnerReferenceIndex(),
			new MethodFileIndex(),
		);
		references.append_file({
			file: "consumer.ts",
			absolute_file: "/project/consumer.ts",
			imports: new Set(),
			ast,
			reference_aliases: [],
		});

		const indexed_snapshot = references.snapshot(new Set(["RunnerContract"]));
		const candidate_files = indexed_snapshot.contract_method_files.get("run") ?? [];
		expect({
			file_is_indexed: indexed_snapshot.files_by_name.has("consumer.ts"),
			protocol_candidate_files: candidate_files.map((file) => file.file),
		}).toEqual({ file_is_indexed: true, protocol_candidate_files: ["consumer.ts"] });
	});

	test("collects callable references owned by a consumer", () => {
		const owned_references = new CallableFileReferences();
		owned_references.append({
			name: "run",
			kind: "method",
			target_file: "service.ts",
			owner: "Service",
			caller_owner: "Consumer",
			is_call: true,
			dynamic: false,
			line: 1,
			call_use: {
				assigned_name: "",
				assigned_type_name: "",
				callee_name: "run",
				receiver_name: "service",
				receiver_constructor_name: "Service",
				deferred: false,
			},
		});
		owned_references.finish();

		expect(owned_references.owned_references("method", "run")).toHaveLength(1);
	});

	test("indexes source call references by their source file", () => {
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const consumer_options = ast_file_fixture.options("consumer.ts", "service.run();");
		const ast_file = new TypeScriptAstFile("consumer.ts", "service.run();", consumer_options);
		const parsed_file = ast_file.normalized();
		const references = new CallableUsageReferences(
			new SourceReferenceIndex<string>(),
			new OwnerReferenceIndex(),
			new MethodFileIndex(),
		);
		references.append_file({
			file: "consumer.ts",
			absolute_file: "/project/consumer.ts",
			imports: new Set(),
			ast: parsed_file,
			reference_aliases: [],
		});
		const snapshot = references.snapshot(new Set());
		const indexed_file = snapshot.references_by_file.get("consumer.ts");
		let call_reference_count = 0;
		if (indexed_file !== undefined) {
			call_reference_count = Array.from(indexed_file.values()).flat().length;
		}

		expect({
			file_is_indexed: indexed_file !== undefined,
			call_reference_count,
		}).toEqual({ file_is_indexed: true, call_reference_count: 1 });
	});
});
