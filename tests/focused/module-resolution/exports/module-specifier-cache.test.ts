import { describe, expect, test } from "@jest/globals";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { TypeScriptModuleExportsContext } from "src/focused/module-resolution/exports/type_script_module_exports_context";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { TypeScriptCompositionModel } from "src/linting/composition/type_script_composition_model";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import ts from "typescript";

describe("module specifier cache ownership", () => {
	test("resolves a composition import for the first shared-module importer", () => {
		const source_file_map_cache = new SourceFileMapCache();
		const source_io = new InMemoryProjectSourceIO(new Map(), new NodePathAdapter());
		const target = ts.createSourceFile(
			"/project/src/shared.ts",
			"export class Shared {}",
			ts.ScriptTarget.Latest,
			true,
		);
		const first = ts.createSourceFile(
			"/project/one.ts",
			'import { Shared } from "src/shared";',
			ts.ScriptTarget.Latest,
			true,
		);
		const second = ts.createSourceFile(
			"/project/two.ts",
			'import { Shared } from "src/shared";',
			ts.ScriptTarget.Latest,
			true,
		);
		const sources = new Map([
			[target.fileName, target],
			[first.fileName, first],
			[second.fileName, second],
		]);
		const exports_context = new TypeScriptModuleExportsContext({
			project_root: "/project",
			source_files: source_file_map_cache.for_map(sources),
			filesystem_fallback: false,
			source_io,
			path_adapter: new NodePathAdapter(),
			typescript: (() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		});
		const resolver = exports_context.module_exports();
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const model = new TypeScriptCompositionModel({
			file: first.fileName,
			source_file: first,
			export_resolver: resolver,
			ast_adapters,
		});
		const imports = [...model.imports()];
		expect(imports).toEqual([["Shared", { file: target.fileName, name: "Shared" }]]);
	});

	test("resolves a composition import for the second shared-module importer", () => {
		const source_file_map_cache = new SourceFileMapCache();
		const source_io = new InMemoryProjectSourceIO(new Map(), new NodePathAdapter());
		const target = ts.createSourceFile(
			"/project/src/shared.ts",
			"export class Shared {}",
			ts.ScriptTarget.Latest,
			true,
		);
		const first = ts.createSourceFile(
			"/project/one.ts",
			'import { Shared } from "src/shared";',
			ts.ScriptTarget.Latest,
			true,
		);
		const second = ts.createSourceFile(
			"/project/two.ts",
			'import { Shared } from "src/shared";',
			ts.ScriptTarget.Latest,
			true,
		);
		const sources = new Map([
			[target.fileName, target],
			[first.fileName, first],
			[second.fileName, second],
		]);
		const exports_context = new TypeScriptModuleExportsContext({
			project_root: "/project",
			source_files: source_file_map_cache.for_map(sources),
			filesystem_fallback: false,
			source_io,
			path_adapter: new NodePathAdapter(),
			typescript: (() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		});
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const model = new TypeScriptCompositionModel({
			file: second.fileName,
			source_file: second,
			export_resolver: exports_context.module_exports(),
			ast_adapters: ast_adapter_factory.dependencies(),
		});
		const imports = [...model.imports()];
		expect(imports).toEqual([["Shared", { file: target.fileName, name: "Shared" }]]);
	});

	test("resolves a non-relative module across importers and resolvers", () => {
		const source_file_map_cache = new SourceFileMapCache();
		const source_io = new InMemoryProjectSourceIO(new Map(), new NodePathAdapter());
		const file = "/project/src/shared.ts";
		const source = ts.createSourceFile(file, "export const VALUE = 1;", ts.ScriptTarget.Latest, true);
		const sources = new Map([[file, source]]);
		const source_resolver = source_file_map_cache.for_map(sources);
		const first_context = new TypeScriptModuleExportsContext({
			project_root: "/project",
			source_files: source_resolver,
			filesystem_fallback: false,
			source_io,
			path_adapter: new NodePathAdapter(),
			typescript: (() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		});
		const first = first_context.module_exports();
		const second_context = new TypeScriptModuleExportsContext({
			project_root: "/project",
			source_files: source_resolver,
			filesystem_fallback: false,
			source_io,
			path_adapter: new NodePathAdapter(),
			typescript: (() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		});
		const second = second_context.module_exports();
		const first_file = first.module_symbol("/project/one.ts", "src/shared");
		const second_file = second.module_symbol("/project/two.ts", "src/shared");
		expect({ first_file, second_file }).toEqual({ first_file: file, second_file: file });
	});

	test("resolves missing non-relative modules consistently across importers", () => {
		const source_file_map_cache = new SourceFileMapCache();
		const source_io = new InMemoryProjectSourceIO(new Map(), new NodePathAdapter());
		const source_resolver = source_file_map_cache.for_map(new Map());
		const exports_context = new TypeScriptModuleExportsContext({
			project_root: "/project",
			source_files: source_resolver,
			filesystem_fallback: false,
			source_io,
			path_adapter: new NodePathAdapter(),
			typescript: (() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		});
		const resolver = exports_context.module_exports();
		const first_file = resolver.module_symbol("/project/one.ts", "missing");
		const second_file = resolver.module_symbol("/project/two.ts", "missing");
		expect({ first_file, second_file }).toEqual({ first_file: "", second_file: "" });
	});

	test("keeps relative imports tied to the importing directory", () => {
		const source_file_map_cache = new SourceFileMapCache();
		const source_io = new InMemoryProjectSourceIO(new Map(), new NodePathAdapter());
		const first = ts.createSourceFile(
			"/project/one/shared.ts",
			"export const FIRST = 1;",
			ts.ScriptTarget.Latest,
			true,
		);
		const second = ts.createSourceFile(
			"/project/two/shared.ts",
			"export const SECOND = 2;",
			ts.ScriptTarget.Latest,
			true,
		);
		const exports_context = new TypeScriptModuleExportsContext({
			project_root: "/project",
			source_files: source_file_map_cache.for_map(
				new Map([
					[first.fileName, first],
					[second.fileName, second],
				]),
			),
			filesystem_fallback: false,
			source_io,
			path_adapter: new NodePathAdapter(),
			typescript: (() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		});
		const resolver = exports_context.module_exports();
		const first_file = resolver.module_symbol("/project/one/use.ts", "./shared");
		const second_file = resolver.module_symbol("/project/two/use.ts", "./shared");
		expect({ first_file, second_file }).toEqual({ first_file: first.fileName, second_file: second.fileName });
	});

	test("keeps non-relative imports separate for different project roots", () => {
		const source_file_map_cache = new SourceFileMapCache();
		const source_io = new InMemoryProjectSourceIO(new Map(), new NodePathAdapter());
		const first = ts.createSourceFile("/one/shared.ts", "export const FIRST = 1;", ts.ScriptTarget.Latest, true);
		const second = ts.createSourceFile("/two/shared.ts", "export const SECOND = 2;", ts.ScriptTarget.Latest, true);
		const sources = new Map([
			[first.fileName, first],
			[second.fileName, second],
		]);
		const source_resolver = source_file_map_cache.for_map(sources);
		const first_context = new TypeScriptModuleExportsContext({
			project_root: "/one",
			source_files: source_resolver,
			filesystem_fallback: false,
			source_io,
			path_adapter: new NodePathAdapter(),
			typescript: (() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		});
		const first_resolver = first_context.module_exports();
		const module_second_context = new TypeScriptModuleExportsContext({
			project_root: "/two",
			source_files: source_resolver,
			filesystem_fallback: false,
			source_io,
			path_adapter: new NodePathAdapter(),
			typescript: (() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		});
		const second_resolver = module_second_context.module_exports();
		const first_file = first_resolver.module_symbol("/one/use.ts", "shared");
		const second_file = second_resolver.module_symbol("/two/use.ts", "shared");
		expect({ first_file, second_file }).toEqual({ first_file: first.fileName, second_file: second.fileName });
	});
});
