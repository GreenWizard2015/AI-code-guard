import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import { AST_SOURCE } from "tests/core/constants/ast_nodes/constants";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

describe("TypeScript class metadata", () => {
	test("extracts top-level classes and methods", () => {
		const file = "fixture.ts";
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const parsed = new TypeScriptAstFile(file, AST_SOURCE, fixture.options(file, AST_SOURCE));
		const class_nodes = parsed.classes();
		const class_details = {
			classes: class_nodes.map((node) => node.identity.name),
			methods: class_nodes.map((class_node) =>
				class_node.structure.methods.map((node) => [node.identity.name, node.metrics.argument_count]),
			),
			sloc: class_nodes.map((class_node) => class_node.identity.sloc),
			lines: class_nodes.map((class_node) => class_node.identity.lines),
			base_class_names: class_nodes.map((class_node) => class_node.structure.base_class_names),
			argument_uses: class_nodes.flatMap((class_node) =>
				class_node.structure.methods.flatMap((method) => method.signature.argument_uses),
			),
		};
		expect(class_details).toEqual({
			classes: ["Service", "Worker"],
			sloc: [4, 3],
			lines: [4, 3],
			base_class_names: [["Record"], []],
			methods: [
				[
					["constructor", 1],
					["run", 2],
				],
				[["execute", 0]],
			],
			argument_uses: expect.arrayContaining([expect.objectContaining({ name: "first", count: 4 })]),
		});
	});

	test("collects nested classes, interfaces, and class-expression variable names", () => {
		const file = "nested.ts";
		const source_text =
			"const Service = class {}; class Outer { run(): void { class Nested {} } } namespace Shapes { export interface Shape { id: string; } }";
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const options = fixture.options(file, source_text);
		const parsed = new TypeScriptAstFile(file, source_text, options);
		const declarations = parsed.classes();

		const nested_details = {
			names: declarations.map((node) => node.identity.name),
			fields: declarations.map((node) => node.field_analysis.fields.map((field) => field.name)),
		};
		expect({
			declaration_count: nested_details.names.length,
			declarations: Object.fromEntries(nested_details.names.map((name, index) => [name, nested_details.fields[index]])),
		}).toEqual({
			declaration_count: 4,
			declarations: { Service: [], Outer: [], Nested: [], Shape: ["id"] },
		});
	});

	test("distinguishes template, generic, named, and basic arguments", () => {
		const file = "typed-arguments.ts";
		const source_text = [
			"class Result {}",
			"class Service<T> {",
			"  run(this: Service<T>, value: T, result: Promise<Result>, id: string) {",
			"    return [this, value, result, id];",
			"  }",
			"}",
		].join("\n");
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const options = fixture.options(file, source_text);
		const parsed = new TypeScriptAstFile(file, source_text, options);

		const typed_arguments = parsed
			.classes()
			.flatMap((class_node) => class_node.structure.methods)
			.flatMap((method) => method.signature.typed_arguments);
		const arguments_by_name = Object.fromEntries(
			typed_arguments.map((argument) => [argument.name, { type: argument.type, kind: argument.kind }]),
		);
		expect({ argument_count: typed_arguments.length, arguments_by_name }).toEqual({
			argument_count: 4,
			arguments_by_name: {
				this: { type: "Service<T>", kind: "generic" },
				value: { type: "T", kind: "template" },
				result: { type: "Promise<Result>", kind: "generic" },
				id: { type: "string", kind: "basic" },
			},
		});
	});

	test("normalizes local boolean aliases in callable parameter metadata", () => {
		const file = "boolean-aliases.ts";
		const source_text = [
			"type Enabled = boolean;",
			"class Service {",
			"  run(enabled: Enabled, label: string) {",
			"    return `${enabled}: ${label}`;",
			"  }",
			"}",
		].join("\n");
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const options = fixture.options(file, source_text);
		const parsed = new TypeScriptAstFile(file, source_text, options);

		const callable_arguments = parsed
			.classes()
			.flatMap((class_node) => class_node.structure.methods.map((method) => method.signature.typed_arguments));
		expect(callable_arguments).toEqual([
			[
				{ name: "enabled", type: "boolean", kind: "named" },
				{ name: "label", type: "string", kind: "basic" },
			],
		]);
	});
});
