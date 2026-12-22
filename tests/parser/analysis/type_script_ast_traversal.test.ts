import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import ts from "typescript";

import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

describe("TypeScriptAstTraversal", () => {
	test("reuses traversal results and preserves constructor state", () => {
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create(
			"item.ts",
			"class Service { constructor() { this.value = 1; } run() { return this.value; } }",
		);
		const traversal = new TypeScriptAstTraversal(ast_file.source_file_node(), ast_file_fixture.module_dependencies());
		let first_count = 0;
		let second_count = 0;
		let child_count = 0;
		let constructor_body = false;
		traversal.visit(({ node, inside_constructor }) => {
			first_count += 1;
			if (inside_constructor && ts.isBlock(node)) {
				constructor_body = true;
			}
		});
		traversal.visit(() => {
			second_count += 1;
		});
		traversal.visit_descendants(() => {
			child_count += 1;
		});

		expect({
			reused: second_count === first_count,
			constructor_body,
			traversed_nodes: first_count > 1,
			children_exclude_root: child_count === first_count - 1,
		}).toEqual({
			reused: true,
			constructor_body: true,
			traversed_nodes: true,
			children_exclude_root: true,
		});
	});

	test("visits registered syntax and prunes nested traversal", () => {
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create("calls.ts", "function run() { outer(inner()); }");
		const traversal = new TypeScriptAstTraversal(ast_file.source_file_node(), ast_file_fixture.module_dependencies());
		const visited_kinds = new Uint8Array(ts.SyntaxKind.Count);
		visited_kinds[ts.SyntaxKind.CallExpression] = 1;
		const calls: string[] = [];
		const pruned_calls: string[] = [];

		traversal.visit_registered_nodes(
			ast_file.source_file_node(),
			(node) => {
				calls.push(node.getText());
				return true;
			},
			visited_kinds,
		);
		traversal.visit_registered_nodes(
			ast_file.source_file_node(),
			(node) => {
				pruned_calls.push(node.getText());
				return node.getText() !== "outer(inner())";
			},
			visited_kinds,
		);

		expect({ calls, pruned_calls }).toEqual({
			calls: ["outer(inner())", "inner()"],
			pruned_calls: ["outer(inner())"],
		});
	});

	test("preserves callable owners during branch analysis", () => {
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create(
			"branches.ts",
			"function run() { if (true) { return 1; } }\nconst nested = () => { if (false) { return 2; } };",
		);
		const traversal = new TypeScriptAstTraversal(ast_file.source_file_node(), ast_file_fixture.module_dependencies());
		const owners: string[] = [];
		traversal.visit_function_owners((node, owner) => {
			if (!ts.isIfStatement(node)) {
				return;
			}
			if (!ts.isFunctionDeclaration(owner)) {
				return;
			}
			if (owner.name === undefined) {
				return;
			}
			owners.push(owner.name.text);
		});

		expect(owners).toEqual(["run"]);
	});

	test("caches ordered declaration projections including nested declarations", () => {
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create(
			"declarations.ts",
			"namespace Outer { export type First = string; export class Service {} export interface Contract {} namespace Inner { export type Nested = number; export class Worker {} } export type Last = boolean; }",
		);
		const traversal = new TypeScriptAstTraversal(ast_file.source_file_node(), ast_file_fixture.module_dependencies());
		const declarations = traversal.declaration_lists();
		const second_read = traversal.declaration_lists();
		const other_file = ast_file_fixture.create("other.ts", "type Other = string;");
		const other_traversal = new TypeScriptAstTraversal(
			other_file.source_file_node(),
			ast_file_fixture.module_dependencies(),
		);
		const other_declarations = other_traversal.declaration_lists();
		const aliases = declarations.type_aliases.map((declaration) => declaration.name.text);
		const class_names = declarations.class_interface_nodes.map((declaration) => {
			if (ts.isClassLike(declaration) || ts.isInterfaceDeclaration(declaration)) {
				if (declaration.name !== undefined) {
					return declaration.name.text;
				}
			}
			return "";
		});
		const shapes = declarations.shape_nodes.map((declaration) => {
			if (ts.isInterfaceDeclaration(declaration) || ts.isTypeAliasDeclaration(declaration)) {
				return declaration.name.text;
			}
			return "";
		});

		expect({
			same_projection: declarations === second_read,
			aliases: {
				first: aliases[0],
				second: aliases[1],
				third: aliases[2],
				count: aliases.length,
			},
			class_names: {
				first: class_names[0],
				second: class_names[1],
				third: class_names[2],
				count: class_names.length,
			},
			shapes: {
				first: shapes[0],
				second: shapes[1],
				third: shapes[2],
				fourth: shapes[3],
				count: shapes.length,
			},
			isolated_file: other_declarations.type_aliases.map((declaration) => declaration.name.text),
		}).toEqual({
			same_projection: true,
			aliases: { first: "First", second: "Nested", third: "Last", count: 3 },
			class_names: { first: "Service", second: "Contract", third: "Worker", count: 3 },
			shapes: { first: "First", second: "Contract", third: "Nested", fourth: "Last", count: 4 },
			isolated_file: ["Other"],
		});
	});
});
