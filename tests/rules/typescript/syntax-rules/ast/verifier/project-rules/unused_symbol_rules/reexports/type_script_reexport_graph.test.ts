import { describe, expect, test } from "@jest/globals";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { TypeScriptReexportGraph } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/reexports/type_script_reexport_graph";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { TypeScriptReexportTestFixture } from "tests/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/reexports/type_script_reexport_test_fixture";

describe("TypeScript re-export resolution", () => {
	test("indexes local imports once for referenced names", () => {
		const count = 64;
		const importer = "/project/consumer.ts";
		const dependency = "/project/dependency.ts";
		const routes = new Map<string, string>([[`${importer}\u0000./dependency`, dependency]]);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const fixture = new TypeScriptReexportTestFixture(routes, new SourceFileMapCache(), ast_adapters);
		const names = Array.from({ length: count }, (_, index) => `Exported${index}`);
		const sources = fixture.source_records(
			new Map([
				[
					importer,
					names.map((name, index) => `import type { ${name} as local_${index} } from "./dependency";`).join("\n"),
				],
				[dependency, names.map((name) => `export type ${name} = string;`).join("\n")],
			]),
		);
		const definitions = new Map([[dependency, fixture.type_definitions(dependency, names)]]);
		const graph = new TypeScriptReexportGraph({
			scanner: fixture,
			available_files: new Set(sources.keys()),
			sources_by_path: sources,
			definitions_by_file: definitions,
			module_binding_adapter: ast_adapters.module_analysis.module_bindings,
			expression_literal_adapter: ast_adapters.expressions.literals,
		});
		const found = names.map((_name, index) => graph.resolve_import(importer, `local_${index}`).length);
		const missing = names.map((_name, index) => graph.resolve_import(importer, `missing_${index}`).length);
		expect({ found, missing, lookups: fixture.resolved_path_count() }).toEqual({
			found: Array.from({ length: count }, () => 1),
			missing: Array.from({ length: count }, () => 0),
			lookups: count,
		});
	});

	test("traverses one shared re-export for many importers", () => {
		const count = 48;
		const barrel = "/project/barrel.ts";
		const dependency = "/project/dependency.ts";
		const importers = Array.from({ length: count }, (_, index) => `/project/consumer_${index}.ts`);
		const routes = new Map([
			...importers.map((file) => [`${file}\u0000./barrel`, barrel] as const),
			[`${barrel}\u0000./dependency`, dependency] as const,
		]);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const fixture = new TypeScriptReexportTestFixture(routes, new SourceFileMapCache(), ast_adapters);
		const sources = fixture.source_records(
			new Map([
				...importers.map((file) => [file, 'import type { Shape as LocalShape } from "./barrel";'] as const),
				[barrel, 'export * from "./dependency";'],
				[dependency, "export type Shape = { value: string };"],
			]),
		);
		const definitions = new Map([[dependency, fixture.type_definitions(dependency, ["Shape"])]]);
		const graph = fixture.reexport_graph(sources, definitions, new Set(sources.keys()));
		const results = importers.map((file) => graph.resolve_import(file, "LocalShape").map((item) => item.name));
		expect({ results, lookups: fixture.resolved_path_count() }).toEqual({
			results: Array.from({ length: count }, () => ["Shape"]),
			lookups: count + 1,
		});
	});

	test("returns no definition while the imported source is missing", () => {
		const importer = "/project/consumer.ts";
		const dependency = "/project/dependency.ts";
		const routes = new Map<string, string>([[`${importer}\u0000./dependency`, dependency]]);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const fixture = new TypeScriptReexportTestFixture(routes, new SourceFileMapCache(), ast_adapters);
		const state = fixture.missing_source_graph_state(importer, dependency, "./dependency");
		const unresolved = state.graph.resolve_import(importer, "Shape");
		expect(unresolved).toEqual([]);
	});

	test("invalidates the missing-source result after source registration", () => {
		const importer = "/project/consumer.ts";
		const dependency = "/project/dependency.ts";
		const routes = new Map<string, string>([[`${importer}\u0000./dependency`, dependency]]);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const fixture = new TypeScriptReexportTestFixture(routes, new SourceFileMapCache(), ast_adapters);
		const state = fixture.missing_source_graph_state(importer, dependency, "./dependency");
		fixture.register_missing_source(state, dependency);
		const resolved = state.graph.resolve_import(importer, "Shape").map((item) => item.name);
		expect(resolved).toEqual(["Shape"]);
	});
});
