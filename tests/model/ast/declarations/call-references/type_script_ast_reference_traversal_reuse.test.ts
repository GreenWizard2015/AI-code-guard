import { describe, expect, test } from "@jest/globals";
import { TypeScriptCallReferenceCollector } from "src/model/ast/declarations/call-references/type_script_call_reference_collector";
import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";
import ts from "typescript";

describe("TypeScript AST reference traversal reuse", () => {
	test("preserves owners through anonymous and named classes", () => {
		const source_text =
			"class Outer { run(): void { const outer = 1; const anonymous = class { run(): void { const inner = 2; class Named { run(): void { const nested = 3; } } } }; } }";
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create("owners.ts", source_text);
		const traversal = new TypeScriptAstTraversal(ast_file.source_file_node(), ast_file_fixture.module_dependencies());
		const owners = new Map<string, string>();
		traversal.visit((traversal_node) => {
			const { node, owner } = traversal_node;
			if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
				owners.set(node.name.text, owner);
			}
		});

		const owner_entries = [...owners];
		expect({
			count: owner_entries.length,
			owners: Object.fromEntries(owner_entries),
		}).toEqual({
			count: 4,
			owners: { outer: "Outer", anonymous: "Outer", inner: "", nested: "Named" },
		});
	});

	test("keeps constructor state on its child nodes", () => {
		const source_text = "class Subject { constructor() { const value = 1; } }";
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create("constructor.ts", source_text);
		const traversal = new TypeScriptAstTraversal(ast_file.source_file_node(), ast_file_fixture.module_dependencies());
		const contexts: string[] = [];
		traversal.visit(({ node, inside_constructor, function_owner }) => {
			if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === "value") {
				contexts.push(`${ts.SyntaxKind[function_owner.kind]}:${inside_constructor}`);
			}
		});

		expect(contexts).toEqual(["Constructor:true"]);
	});

	test("collects callable references through the prepared traversal", () => {
		const file = "/virtual/consumer.ts";
		const text = "const service = new Service(); service.execute();";
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_options = ast_file_fixture.options(file, text);
		const collector = new TypeScriptCallReferenceCollector(ast_options);

		const references = collector.collect();

		expect(references.map(({ name, is_call }) => ({ name, is_call }))).toEqual([
			{ name: "Service", is_call: false },
			{ name: "execute", is_call: true },
		]);
	});
});
