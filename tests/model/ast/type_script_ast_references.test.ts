import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

describe("TypeScriptAstFile references", () => {
	test("keeps normalized reference collections stable across repeated reads", () => {
		const file = "references.ts";
		const source = "function read(value: Root): void { value.child.leaf(); }";
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const parsed = new TypeScriptAstFile(file, source, fixture.options(file, source));

		const first = parsed.normalized();
		const second = parsed.normalized();

		expect(second.references.attribute_accesses).toEqual(first.references.attribute_accesses);
		expect(second.references.call_references).toEqual(first.references.call_references);
	});

	test("collects literal metadata during the shared tree traversal", () => {
		const file = "literal-metadata.ts";
		const source = ['const MESSAGE = "a repeated message value";', 'const result = "a repeated message value";'].join(
			"\n",
		);
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const parsed = new TypeScriptAstFile(file, source, fixture.options(file, source));

		const metadata = parsed.normalized();
		expect({
			constant_names: metadata.references.literal_constants.map((item) => item.name),
			references: metadata.references.literal_references.map((item) => item.value),
		}).toEqual({
			constant_names: ["MESSAGE"],
			references: ["a repeated message value"],
		});
	});

	test("collects all metadata categories from the indexed AST nodes", () => {
		const file = "metadata-categories.ts";
		const source = [
			'import { external_value } from "./external";',
			"export type Result = { value: string };",
			'const MESSAGE = "ready metadata";',
			'const result = "ready metadata";',
			"export function read(input: Result): string {",
			"  return input.value + MESSAGE + result + external_value;",
			"}",
		].join("\n");
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const parsed = new TypeScriptAstFile(file, source, fixture.options(file, source));
		const references = parsed.normalized().references;
		const expected_named_symbols = ["value", "MESSAGE", "read", "input"];
		const expected_symbol_references = ["Result", "input", "MESSAGE", "external_value"];

		expect({
			named_symbols: references.named_symbols.map(({ name }) => name),
			type_declarations: references.type_declarations.map(({ name }) => name),
			symbol_references: references.symbol_references.map(({ name }) => name),
			literal_references: references.literal_references.map(({ value }) => value),
		}).toEqual({
			named_symbols: expect.arrayContaining(expected_named_symbols),
			type_declarations: ["Result"],
			symbol_references: expect.arrayContaining(expected_symbol_references),
			literal_references: ["ready metadata"],
		});
	});

	test("preserves owners through nested property and factory references", () => {
		const file = "owners.ts";
		const source = [
			"class Leaf { run(): void {} }",
			"class Factory { create(): Leaf { return new Leaf(); } }",
			"const factory = new Factory();",
			"const holder = { leaf: new Leaf() };",
			"const leaf = holder.leaf;",
			"const created = factory.create();",
			"created.run();",
		].join("\n");
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const parsed = new TypeScriptAstFile(file, source, fixture.options(file, source));

		const calls = parsed.normalized().references.call_references;
		expect(calls).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ owner: "Leaf", name: "run" }),
				expect.objectContaining({ owner: "Factory", name: "create", target_file: "owners.ts" }),
			]),
		);
	});

	test("resolves local instance calls without assigning owners to unresolved receivers", () => {
		const file = "local-instance-owner.ts";
		const source = [
			"class Transitions {}",
			"class Scanner { constructor(transitions: Transitions) {} scan(text: string): void {} }",
			"class Rules {",
			"  collect(text: string): void {",
			"    const transitions = new Transitions();",
			"    const scanner = new Scanner(transitions);",
			"    scanner.scan(text);",
			"    missing.scan(text);",
			"  }",
			"}",
		].join("\n");
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const parsed = new TypeScriptAstFile(file, source, fixture.options(file, source));
		const scan_references = parsed
			.normalized()
			.references.call_references.filter((reference) => reference.name === "scan");

		expect(scan_references).toEqual([
			expect.objectContaining({ owner: "Scanner", target_file: file }),
			expect.objectContaining({ owner: "missing", target_file: "" }),
		]);
	});

	test("collects callable references alongside unrelated tree nodes", () => {
		const file = "reference-candidates.ts";
		const source = [
			"type Label = string;",
			"const count = 1;",
			"function run(service: Service, label: Label): void {",
			"  const current = service;",
			"  service.execute(label);",
			"}",
		].join("\n");
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const parsed = new TypeScriptAstFile(file, source, fixture.options(file, source));

		const references = parsed.normalized().references.call_references;
		const expected_reference_names = ["service", "label", "execute"];
		expect(references.map((reference) => reference.name)).toEqual(expected_reference_names);
	});

	test("does not inherit a class receiver through an ordinary nested function", () => {
		const file = "receiver-scope.ts";
		const source = [
			"class Service { execute(): void {} }",
			"class Holder {",
			"  service = new Service();",
			"  run(): void {",
			"    function invoke(): void { this.service.execute(); }",
			"    invoke();",
			"  }",
			"}",
		].join("\n");
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const parsed = new TypeScriptAstFile(file, source, fixture.options(file, source));

		const execute_references = parsed
			.normalized()
			.references.call_references.filter((reference) => reference.name === "execute");

		expect(execute_references).toEqual([expect.objectContaining({ owner: "", target_file: "" })]);
	});

	test("keeps arrow and explicit this receivers bound to their own owners", () => {
		const file = "typed-receiver-scope.ts";
		const source = [
			"class Service { execute(): void {} }",
			"class OtherHolder { service = new Service(); }",
			"class Holder {",
			"  service = new Service();",
			"  run(): void {",
			"    const invoke_arrow = (): void => this.service.execute();",
			"    function invoke(this: OtherHolder): void { this.service.execute(); }",
			"    invoke.call(new OtherHolder());",
			"  }",
			"}",
		].join("\n");
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const parsed = new TypeScriptAstFile(file, source, fixture.options(file, source));

		const execute_references = parsed
			.normalized()
			.references.call_references.filter((reference) => reference.name === "execute");

		expect(execute_references).toEqual([
			expect.objectContaining({ owner: "Service", target_file: "typed-receiver-scope.ts" }),
			expect.objectContaining({ owner: "Service", target_file: "typed-receiver-scope.ts" }),
		]);
	});
});
