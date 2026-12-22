import assert from "node:assert/strict";
import { describe, expect, test } from "@jest/globals";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { AstPropertyBindingIndex } from "src/model/ast/ast_property_binding_index";
import { AstPropertySourceIndexCache } from "src/model/ast/ast_property_source_index_cache";
import { AstPropertySourceGraph } from "src/rules/typescript/syntax-rules/ast/ast_property_source_graph";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import type { TypeScriptModuleSymbolReference } from "src/type_script_module_protocols";
import ts from "typescript";

describe("AST property source graph", () => {
	test("uses the project source resolver for imported files", () => {
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const root = ts.createSourceFile(
			"/project/src/consumer.ts",
			'import { Model } from "./model";\nconst value: Model = {} as Model;\n',
			ts.ScriptTarget.Latest,
			true,
		);
		const imported = ts.createSourceFile("/project/src/model.ts", "interface Model {}", ts.ScriptTarget.Latest, true);
		const source_file_map_cache = new SourceFileMapCache();
		const graph = new AstPropertySourceGraph({
			root_source: root,
			declarations: new Map(),
			module_path: {
				module_symbol: (): string => "/project/src/model.ts",
				resolve: (reference: TypeScriptModuleSymbolReference): TypeScriptModuleSymbolReference => reference,
			},
			source_resolver: source_file_map_cache.for_map(new Map([["/project/src/model.ts", imported]])),
			source_index: new AstPropertySourceIndexCache(
				new AstPropertyBindingIndex(ast_adapters),
				ast_adapters.declarations.named,
			),
			ast_adapters: {
				expressions: ast_adapters.expressions,
				module_bindings: ast_adapters.module_analysis.module_bindings,
				type_nodes: ast_adapters.module_analysis.type_nodes,
			},
		});
		expect(graph.source("/project/src/model.ts")).toBe(imported);
	});

	test("keeps the root source for an unresolved file", () => {
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const root = ts.createSourceFile("/project/src/root.ts", "const value = 1;", ts.ScriptTarget.Latest, true);
		const source_file_map_cache = new SourceFileMapCache();
		const graph = new AstPropertySourceGraph({
			root_source: root,
			declarations: new Map(),
			module_path: {
				module_symbol: (): string => "",
				resolve: (reference: TypeScriptModuleSymbolReference): TypeScriptModuleSymbolReference => reference,
			},
			source_resolver: source_file_map_cache.for_map(new Map()),
			source_index: new AstPropertySourceIndexCache(
				new AstPropertyBindingIndex(ast_adapters),
				ast_adapters.declarations.named,
			),
			ast_adapters: {
				expressions: ast_adapters.expressions,
				module_bindings: ast_adapters.module_analysis.module_bindings,
				type_nodes: ast_adapters.module_analysis.type_nodes,
			},
		});

		expect(graph.source("/project/src/missing.ts")).toBe(root);
	});

	test("loads each re-exported source once in a diamond", () => {
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const root = ts.createSourceFile(
			"/project/src/root.ts",
			'import { A } from "./b0";\nconst value: A = {} as A;\n',
			ts.ScriptTarget.Latest,
			true,
		);
		const sources = new Map<string, ts.SourceFile>([[root.fileName, root]]);
		const source_file_map_cache = new SourceFileMapCache();
		for (let index = 0; index < 4; index += 1) {
			const next = index + 1;
			let text = `export { A } from \"./b${next}\";\nexport { A as B } from \"./b${next}\";`;
			if (next === 4) {
				text = "export interface A { required: number }";
			}
			sources.set(
				`/project/src/b${index}.ts`,
				ts.createSourceFile(`/project/src/b${index}.ts`, text, ts.ScriptTarget.Latest, true),
			);
		}
		const graph = new AstPropertySourceGraph({
			root_source: root,
			declarations: new Map(),
			module_path: {
				module_symbol: (source: string, specifier: string): string => {
					if (specifier === "./b0") {
						return "/project/src/b0.ts";
					}
					const match = source.match(/b(\d+)\.ts/u);
					if (match === null) {
						return "";
					}
					const current = Number(match[1]);
					const next = current + 1;
					if (!sources.has(`/project/src/b${next}.ts`)) {
						return "";
					}
					return `/project/src/b${next}.ts`;
				},
				resolve: (reference: TypeScriptModuleSymbolReference): TypeScriptModuleSymbolReference => reference,
			},
			source_resolver: source_file_map_cache.for_map(sources),
			source_index: new AstPropertySourceIndexCache(
				new AstPropertyBindingIndex(ast_adapters),
				ast_adapters.declarations.named,
			),
			ast_adapters: {
				expressions: ast_adapters.expressions,
				module_bindings: ast_adapters.module_analysis.module_bindings,
				type_nodes: ast_adapters.module_analysis.type_nodes,
			},
		});

		expect(graph.source("/project/src/b3.ts").fileName).toBe("/project/src/b3.ts");
	});

	test("registers declared variable types for lexical lookup", () => {
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const source = ts.createSourceFile(
			"/project/src/bindings.ts",
			'const value: string = "";',
			ts.ScriptTarget.Latest,
			true,
		);
		const statement = source.statements.find(ts.isVariableStatement);
		assert.ok(statement);
		const declaration = statement.declarationList.declarations[0];
		assert.ok(declaration);
		const identifier = declaration.name;
		const unknown_type = ts.factory.createKeywordTypeNode(ts.SyntaxKind.UnknownKeyword);
		const cache = new AstPropertySourceIndexCache(
			new AstPropertyBindingIndex(ast_adapters),
			ast_adapters.declarations.named,
		);
		let resolved_type: ts.TypeNode = unknown_type;
		if (identifier !== undefined && ts.isIdentifier(identifier)) {
			resolved_type = cache.type(identifier, unknown_type);
		}

		expect({ resolved_type, identifier_valid: identifier !== undefined && ts.isIdentifier(identifier) }).toEqual({
			resolved_type: declaration.type,
			identifier_valid: true,
		});
	});
});
