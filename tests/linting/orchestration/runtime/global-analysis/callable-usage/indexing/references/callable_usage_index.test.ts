import { describe, expect, test } from "@jest/globals";
import { SourceReferenceIndex } from "src/core/source_reference_index";
import { MethodFileIndex } from "src/linting/orchestration/runtime/global-analysis/callable-usage/indexing/method_file_index";
import { CallableUsageReferences } from "src/linting/orchestration/runtime/global-analysis/callable-usage/indexing/references/callable_usage_references";
import { OwnerReferenceIndex } from "src/linting/orchestration/runtime/global-analysis/callable-usage/ownership/owner_reference_index";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

describe("callable usage method-file index", () => {
	test("deduplicates references and selects protocol method candidate files", () => {
		const references = new CallableUsageReferences(
			new SourceReferenceIndex<string>(),
			new OwnerReferenceIndex(),
			new MethodFileIndex(),
		);
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		for (const { file, owner } of [
			{ file: "first.ts", owner: "RunnerContract" },
			{ file: "second.ts", owner: "RunnerContract" },
			{ file: "ignored.ts", owner: "ConcreteHelper" },
		]) {
			const source = `declare const runner: ${owner}; runner.run(); runner.run();`;
			const ast = fixture.create(file, source).normalized();
			references.append_file({ file, absolute_file: file, imports: new Set(), ast, reference_aliases: [] });
		}
		const candidates = references.snapshot(new Set(["RunnerContract"])).contract_method_files.get("run") ?? [];

		expect(candidates.map((file) => file.file)).toEqual(["first.ts", "second.ts"]);
	});

	test("reuses cached protocol method candidates for the same owner set", () => {
		const references = new CallableUsageReferences(
			new SourceReferenceIndex<string>(),
			new OwnerReferenceIndex(),
			new MethodFileIndex(),
		);
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const source = "declare const runner: RunnerContract; runner.run();";
		const ast = fixture.create("runner.ts", source).normalized();
		references.append_file({
			file: "runner.ts",
			absolute_file: "runner.ts",
			imports: new Set(),
			ast,
			reference_aliases: [],
		});
		const owners = new Set(["RunnerContract"]);
		const first = references.snapshot(owners).contract_method_files.get("run");
		const repeated = references.snapshot(owners).contract_method_files.get("run");

		expect(repeated).toBe(first);
	});

	test("indexes the first protocol method candidate", () => {
		const references = new CallableUsageReferences(
			new SourceReferenceIndex<string>(),
			new OwnerReferenceIndex(),
			new MethodFileIndex(),
		);
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const source = "declare const runner: RunnerContract; runner.run();";
		const ast = fixture.create("first.ts", source).normalized();
		references.append_file({
			file: "first.ts",
			absolute_file: "first.ts",
			imports: new Set(),
			ast,
			reference_aliases: [],
		});
		const candidates = references.snapshot(new Set(["RunnerContract"])).contract_method_files.get("run") ?? [];

		expect(candidates.map((file) => file.file)).toEqual(["first.ts"]);
	});

	test("adds later protocol method candidates when source references arrive", () => {
		const references = new CallableUsageReferences(
			new SourceReferenceIndex<string>(),
			new OwnerReferenceIndex(),
			new MethodFileIndex(),
		);
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const protocol_names = new Set(["RunnerContract"]);
		const source = "declare const runner: RunnerContract; runner.run();";
		const first_ast = fixture.create("first.ts", source).normalized();
		references.append_file({
			file: "first.ts",
			absolute_file: "first.ts",
			imports: new Set(),
			ast: first_ast,
			reference_aliases: [],
		});
		const next_ast = fixture.create("next.ts", source).normalized();
		references.append_file({
			file: "next.ts",
			absolute_file: "next.ts",
			imports: new Set(),
			ast: next_ast,
			reference_aliases: [],
		});
		const candidates = references.snapshot(protocol_names).contract_method_files.get("run") ?? [];

		expect(candidates.map((file) => file.file)).toEqual(["first.ts", "next.ts"]);
	});

	test.each([
		{ owner: "RunnerContract", expected_file: "runner.ts" },
		{ owner: "WriterContract", expected_file: "writer.ts" },
	])("keeps the $owner candidate separate from other owners", ({ owner, expected_file }) => {
		const references = new CallableUsageReferences(
			new SourceReferenceIndex<string>(),
			new OwnerReferenceIndex(),
			new MethodFileIndex(),
		);
		const file = owner === "RunnerContract" ? "runner.ts" : "writer.ts";
		const source = `declare const service: ${owner}; service.run();`;
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast = fixture.create(file, source).normalized();
		references.append_file({ file, absolute_file: file, imports: new Set(), ast, reference_aliases: [] });
		const candidates = references.snapshot(new Set([owner])).contract_method_files.get("run") ?? [];

		expect(candidates.map((candidate) => candidate.file)).toEqual([expected_file]);
	});

	test("indexes same-name calls by resolved target file", () => {
		const references = new CallableUsageReferences(
			new SourceReferenceIndex<string>(),
			new OwnerReferenceIndex(),
			new MethodFileIndex(),
		);
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast = fixture.create("consumer.ts", "run();").normalized();
		const target_files = ["first.ts", "second.ts"];
		const call_references = ast.references.call_references.flatMap((base_reference) =>
			target_files.map((target_file) => ({ ...base_reference, target_file })),
		);
		references.append_file({
			file: "consumer.ts",
			absolute_file: "consumer.ts",
			imports: new Set(),
			ast: { ...ast, references: { ...ast.references, call_references } },
			reference_aliases: [],
		});
		const groups = references.snapshot(new Set()).references_by_file.get("consumer.ts");
		let keys: string[] = [];
		if (groups !== undefined) {
			keys = Array.from(groups.keys());
		}
		keys.sort();

		expect(keys).toEqual(["function:first.ts:run", "function:second.ts:run"]);
	});

	test("includes later same-name calls under their resolved target file", () => {
		const references = new CallableUsageReferences(
			new SourceReferenceIndex<string>(),
			new OwnerReferenceIndex(),
			new MethodFileIndex(),
		);
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast = fixture.create("consumer.ts", "run();").normalized();
		const target_files = ["first.ts", "second.ts", "third.ts"];
		const call_references = ast.references.call_references.flatMap((base_reference) =>
			target_files.map((target_file) => ({ ...base_reference, target_file })),
		);
		references.append_file({
			file: "consumer.ts",
			absolute_file: "consumer.ts",
			imports: new Set(),
			ast: { ...ast, references: { ...ast.references, call_references } },
			reference_aliases: [],
		});
		const groups = references.snapshot(new Set()).references_by_file.get("consumer.ts");
		let keys: string[] = [];
		if (groups !== undefined) {
			keys = Array.from(groups.keys());
		}
		keys.sort();

		expect(keys).toContain("function:third.ts:run");
	});
});
