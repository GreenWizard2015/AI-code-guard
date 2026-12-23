import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

describe("TypeScript declaration and reference metadata", () => {
	test("keeps declaration metadata bound to each source file", () => {
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const first_file = "first.ts";
		const first_text = "\nconst FIRST = 1;\n";
		const first_options = fixture.options(first_file, first_text);
		const first = new TypeScriptAstFile(first_file, first_text, first_options);
		const second_file = "second.ts";
		const second_text = "\n\nconst SECOND = 2;\n";
		const second_options = fixture.options(second_file, second_text);
		const second = new TypeScriptAstFile(second_file, second_text, second_options);
		const first_symbols = first.normalized().references.named_symbols;
		const second_symbols = second.normalized().references.named_symbols;

		expect({
			first: first_symbols.map(({ name, line }) => [name, line]),
			second: second_symbols.map(({ name, line }) => [name, line]),
		}).toEqual({
			first: [["FIRST", 1]],
			second: [["SECOND", 2]],
		});
	});

	test("collects named import aliases for reference normalization", () => {
		const file = "aliases.ts";
		const source_text = [
			"import { RequestData as RequestAlias, OtherData } from './model';",
			"function read(value: RequestAlias) { return value; }",
		].join("\n");
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const options = fixture.options(file, source_text);
		const parsed = new TypeScriptAstFile(file, source_text, options);

		expect(parsed.normalized().references.reference_aliases).toEqual([{ name: "RequestAlias", target: "RequestData" }]);
	});

	test("collects named symbols from declaration candidates", () => {
		const file = "symbols.ts";
		const source_text = [
			"import { value as _value } from './source';",
			"const module_value = 1;",
			"class Service { field = module_value; run(parameter: string) { return parameter; } }",
			"function read(argument: string) { return argument; }",
		].join("\n");
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const options = fixture.options(file, source_text);
		const parsed = new TypeScriptAstFile(file, source_text, options);

		const required_symbols = {
			import_alias: "_value",
			module_variable: "module_value",
			class_field: "field",
			method_parameter: "parameter",
			function: "read",
			function_parameter: "argument",
		};
		const actual_symbols = new Set(parsed.normalized().references.named_symbols.map((symbol) => symbol.name));
		expect({
			required_symbol_count: Object.values(required_symbols).length,
			all_required_symbols_present: Object.values(required_symbols).every((name) => actual_symbols.has(name)),
		}).toEqual({ required_symbol_count: 6, all_required_symbols_present: true });
	});

	test("retains named symbols while skipping irrelevant syntax nodes", () => {
		const file = "metadata-symbols.ts";
		const source_text = [
			"import { value as _value } from './source';",
			"type Result = { value: string };",
			"function read(argument: string): Result { return { value: argument }; }",
		].join("\n");
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const options = fixture.options(file, source_text);
		const parsed = new TypeScriptAstFile(file, source_text, options);

		const required_symbols = { import_alias: "_value", function: "read", parameter: "argument" };
		const actual_symbols = new Set(parsed.normalized().references.named_symbols.map((symbol) => symbol.name));
		expect(Object.values(required_symbols).every((name) => actual_symbols.has(name))).toBe(true);
	});
});
