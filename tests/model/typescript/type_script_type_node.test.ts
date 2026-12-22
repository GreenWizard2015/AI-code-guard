import ts from "typescript";

import { TypeScriptTypeNode } from "src/model/typescript/type_script_type_node";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { TYPE_NODE_SOURCE } from "tests/core/constants/ast_nodes/constants";

describe("TypeScript type-node details", () => {
	test("wraps type-node predicates and details", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const type_node_adapter = ast_adapters.module_analysis.type_nodes;
		const type_source_file = ts.createSourceFile(
			"types.ts",
			TYPE_NODE_SOURCE,
			ts.ScriptTarget.Latest,
			true,
			ts.ScriptKind.TS,
		);
		const declarations = type_source_file.statements.filter(ts.isTypeAliasDeclaration);
		const declaration_details = declarations.map((declaration) => {
			const type_node = new TypeScriptTypeNode(declaration.type, type_node_adapter);
			return [declaration.name.text, type_node.details()] as const;
		});
		const detail_by_name = new Map(declaration_details);
		/** Responsibilities: _named type detail projection_. **/
		const describe_type = (
			name: string,
		): {
			parenthesized: boolean;
			union: boolean;
			union_count: number;
			function: boolean;
			reference: string;
			argument_count: number;
		} => {
			const detail = detail_by_name.get(name);
			if (detail === undefined) {
				return {
					parenthesized: false,
					union: false,
					union_count: 0,
					function: false,
					reference: "",
					argument_count: 0,
				};
			}
			return {
				parenthesized: detail.parenthesized_type.length > 0,
				union: detail.union,
				union_count: detail.union_types.length,
				function: detail.is_function,
				reference: detail.reference_name,
				argument_count: detail.reference_arguments.length,
			};
		};
		expect({
			Result: describe_type("Result"),
			Union: describe_type("Union"),
			Factory: describe_type("Factory"),
			Collection: describe_type("Collection"),
		}).toEqual({
			Result: { parenthesized: true, union: false, union_count: 0, function: false, reference: "", argument_count: 0 },
			Union: { parenthesized: false, union: true, union_count: 2, function: false, reference: "", argument_count: 0 },
			Factory: { parenthesized: false, union: false, union_count: 0, function: true, reference: "", argument_count: 0 },
			Collection: {
				parenthesized: false,
				union: false,
				union_count: 0,
				function: false,
				reference: "Array",
				argument_count: 1,
			},
		});
	});

	test("classifies primitive keywords and literal unions", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const type_node_adapter = ast_adapters.module_analysis.type_nodes;
		const primitive_source = ts.createSourceFile(
			"primitives.ts",
			'type Text = string; type Literal = "ready" | 4; type Mixed = string | unknown;',
			ts.ScriptTarget.Latest,
			true,
			ts.ScriptKind.TS,
		);
		const declarations = primitive_source.statements.filter(ts.isTypeAliasDeclaration);
		const primitive_results = new Map<string, boolean>();
		for (const declaration of declarations) {
			const type_node = new TypeScriptTypeNode(declaration.type, type_node_adapter);
			primitive_results.set(declaration.name.text, type_node.primitive());
		}
		expect({
			primitive_text: primitive_results.get("Text"),
			primitive_literal_union: primitive_results.get("Literal"),
			primitive_mixed_union: primitive_results.get("Mixed"),
		}).toEqual({
			primitive_text: true,
			primitive_literal_union: true,
			primitive_mixed_union: false,
		});
	});
});
