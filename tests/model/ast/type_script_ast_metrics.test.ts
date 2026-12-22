import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

describe("TypeScriptAstFile metrics", () => {
	test("reports parser diagnostics separately from structural rules", () => {
		const file = "broken.ts";
		const source = "export function broken( {";
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const parsed = new TypeScriptAstFile(file, source, fixture.options(file, source));
		const issues = parsed.normalized().source.parse_issues;

		expect({
			count: issues.length,
			issues: issues.map((issue) => ({ line: issue.line, has_message: issue.message.length > 0 })),
		}).toEqual({ count: 1, issues: [{ line: 0, has_message: true }] });
	});

	test("counts callable body lines independently from SLOC", () => {
		const file = "flow.ts";
		const source = [
			"export async function run_edit_flow(",
			"  editor: Editor,",
			"  input: Input",
			"): Promise<Result> {",
			"  // Formatting and comments do not add callable SLOC.",
			"  return execute({ editor, input });",
			"}",
		].join("\n");
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const parsed = new TypeScriptAstFile(file, source, fixture.options(file, source));

		const functions = parsed.functions();
		expect(functions.map((function_node) => function_node.metrics)).toEqual([
			expect.objectContaining({ lines: 1, sloc: 2 }),
		]);
	});

	test("counts class body lines independently from its declaration", () => {
		const file = "class-lines.ts";
		const source = [
			"export class Service",
			"  extends Base",
			"  implements Contract {",
			"  run(): void {",
			"    execute();",
			"  }",
			"}",
		].join("\n");
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const parsed = new TypeScriptAstFile(file, source, fixture.options(file, source));

		const classes = parsed.classes();
		expect(classes.map((class_node) => class_node.identity)).toEqual([expect.objectContaining({ lines: 3 })]);
	});

	test("excludes member documentation from class body line metrics", () => {
		const file = "class-member-docs.ts";
		const source = [
			"class Service {",
			"  /** Responsibilities: _run the service_. **/",
			"  run(): void {",
			"    execute();",
			"  }",
			"}",
		].join("\n");
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const parsed = new TypeScriptAstFile(file, source, fixture.options(file, source));

		const classes = parsed.classes();
		expect(classes.map((class_node) => class_node.identity)).toEqual([expect.objectContaining({ lines: 3 })]);
	});

	test("counts nested control statements in callable SLOC", () => {
		const file = "nested.ts";
		const source = [
			"function walk(items: string[]): void {",
			"  for (const item of items) {",
			"    if (item) return;",
			"  }",
			"}",
		].join("\n");
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const parsed = new TypeScriptAstFile(file, source, fixture.options(file, source));

		const functions = parsed.functions();
		expect(functions.map((function_node) => function_node.metrics)).toEqual([expect.objectContaining({ sloc: 4 })]);
	});

	test("counts a single call in each control-flow body as two SLOC", () => {
		const file = "control-flow.ts";
		const source = [
			"function conditional(value: boolean): void { if (value) { execute(); } }",
			"function repeated(values: string[]): void { for (const value of values) { execute(value); } }",
			"function guarded(value: boolean): void { while (value) { execute(); } }",
			"function deferred(): void { do { execute(); } while (false); }",
			'function selected(value: string): void { switch (value) { case "a": execute(); break; } }',
			"function conditional_fallback(value: boolean): void { if (value) { execute(); } else { fallback(); } }",
			"function protected_call(): void { try { execute(); } finally { cleanup(); } }",
			"function recovered(): void { try { execute(); } catch (error) { recover(error); } }",
		].join("\n");
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const parsed = new TypeScriptAstFile(file, source, fixture.options(file, source));

		const sloc_values = parsed.functions().map((node) => node.metrics.sloc);
		const expected_sloc_values = [3, 3, 3, 3, 4, 4, 4, 4];
		expect({ count: sloc_values.length, values: sloc_values }).toEqual({ count: 8, values: expected_sloc_values });
	});
});
