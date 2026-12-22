import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import { AST_SOURCE } from "tests/core/constants/ast_nodes/constants";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

describe("TypeScript callable and normalized AST results", () => {
	test("extracts functions and metrics", () => {
		const file = "fixture.ts";
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const options = fixture.options(file, AST_SOURCE);
		const parsed = new TypeScriptAstFile(file, AST_SOURCE, options);
		expect(parsed.functions().map((node) => [node.identity.name, node.metrics.argument_count])).toEqual([
			["build", 2],
			["convert", 1],
		]);
	});

	test("reports callable metrics and normalized issues", () => {
		const file = "fixture.ts";
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const options = fixture.options(file, AST_SOURCE);
		const parsed = new TypeScriptAstFile(file, AST_SOURCE, options);
		expect({
			methods_have_characters: parsed
				.classes()
				.flatMap((node) => node.structure.methods)
				.every((node) => node.metrics.characters > 0),
			functions_have_characters: parsed.functions().every((node) => node.metrics.characters > 0),
			parse_issues: parsed.normalized().source.parse_issues,
		}).toEqual({ methods_have_characters: true, functions_have_characters: true, parse_issues: [] });
	});

	test("does not duplicate class declarations in normalized metadata", () => {
		const file = "fixture.ts";
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const options = fixture.options(file, AST_SOURCE);
		const parsed = new TypeScriptAstFile(file, AST_SOURCE, options);

		expect(parsed.normalized().source.classes.map((node) => node.identity.name)).toEqual(["Service", "Worker"]);
	});

	test("keeps normalized function order aligned with source positions", () => {
		const file = "ordered-functions.ts";
		const source_text =
			"namespace Scope { export function nested() { return 1; } }\nfunction later() { return 2; }\nfunction final() { return 3; }";
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const options = fixture.options(file, source_text);
		const parsed = new TypeScriptAstFile(file, source_text, options);
		const function_names = parsed.functions().map((node) => node.identity.name);

		expect(parsed.normalized().source.functions.map((node) => node.identity.name)).toEqual(function_names);
	});

	test("reuses the normalized TypeScript AST result", () => {
		const file = "item.ts";
		const source_text = "type Item = string;\n";
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const options = fixture.options(file, source_text);
		const ast_file = new TypeScriptAstFile(file, source_text, options);

		const first_result = ast_file.normalized();
		const second_result = ast_file.normalized();

		expect(second_result).toBe(first_result);
	});

	test("reuses the complete cached normalized AST result", () => {
		const file = "item.ts";
		const source_text = "type Item = string;\n";
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const options = fixture.options(file, source_text);
		const ast_file = new TypeScriptAstFile(file, source_text, options);
		const cached_ast = ast_file.normalized();
		const cached_result = {
			...cached_ast,
			references: { ...cached_ast.references, call_references: [] },
		};

		expect(ast_file.reference_normalization(cached_result)).toBe(cached_result);
		expect(ast_file.normalized()).toBe(cached_result);
	});
});
