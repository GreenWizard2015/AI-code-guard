import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { ProjectSourcePython } from "src/core/project-source/project_source_python";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptModuleExportsContext } from "src/focused/module-resolution/exports/type_script_module_exports_context";
import { CompositionModel } from "src/linting/composition/composition_model";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptModuleExports as TypeScriptSourceExports } from "src/parser/analysis/module-resolution/type_script_module_exports";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { TYPESCRIPT_FACADE_FILES } from "tests/bridge/ts/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TestFixture } from "tests/core/test-fixture";
import { CompositionModelFixture } from "tests/linting/composition/composition_model_fixture";
import ts from "typescript";

describe("coding-lint facade resolution part two", () => {
	test("resolves TypeScript type exports through index.ts", () => {
		const ast_adapters = new TypeScriptAstAdapters();
		const dependencies = ast_adapters.dependencies();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const project_source = fixture._project_source;
		const result = project_source.with_in_memory_project(
			TYPESCRIPT_FACADE_FILES,
			({ root, context }) => {
				const source_files = new Map(
					context
						.files()
						.filter((source) => source.language === "typescript")
						.map((source) => [source.absolute_path, source.typescript_ast.source_file_node()] as const),
				);
				const source_file_map_cache = new SourceFileMapCache();
				const exports_context = new TypeScriptModuleExportsContext({
					project_root: root,
					source_files: source_file_map_cache.for_map(source_files),
					filesystem_fallback: false,
					source_io: context.source_io(),
					path_adapter: new NodePathAdapter(),
					typescript: dependencies.typescript,
				});
				const export_resolver = exports_context.module_exports();
				const index_file = join(root, "pkg/index.ts");
				const resolved = export_resolver.resolve({ file: index_file, name: "User" });
				return { resolved_file: resolved.file, expected_file: join(root, "pkg/types.ts") };
			},
			new Map(),
		);
		expect(result.resolved_file).toBe(result.expected_file);
	});

	test("resolves emitted JavaScript imports to TypeScript sources", () => {
		const ast_adapters = new TypeScriptAstAdapters();
		const dependencies = ast_adapters.dependencies();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const project_source = fixture._project_source;
		const files = {
			"service.ts": "export class Service {}\n",
			"consumer.ts": 'import { Service } from "./service.js";\nexport const value = new Service();\n',
		};
		const result = project_source.with_in_memory_project(
			files,
			({ root, context }) => {
				const consumer = context.source_record(join(root, "consumer.ts"));
				const source_files = new Map(
					context
						.files()
						.filter((source) => source.language === "typescript")
						.map((source) => [source.absolute_path, source.typescript_ast.source_file_node()] as const),
				);
				const source_file_map_cache = new SourceFileMapCache();
				const exports_context = new TypeScriptModuleExportsContext({
					project_root: root,
					source_files: source_file_map_cache.for_map(source_files),
					filesystem_fallback: false,
					source_io: context.source_io(),
					path_adapter: new NodePathAdapter(),
					typescript: dependencies.typescript,
				});
				const resolver = exports_context.module_exports();
				if (consumer.language !== "typescript") {
					return { resolved: "", expected: join(root, "service.ts") };
				}
				return {
					resolved: resolver.module_symbol(join(root, "consumer.ts"), "./service.js"),
					expected: join(root, "service.ts"),
				};
			},
			new Map(),
		);
		expect(result.resolved).toBe(result.expected);
	});

	test("does not cache a cycle-blocked negative export result", () => {
		const ast_adapters = new TypeScriptAstAdapters();
		const dependencies = ast_adapters.dependencies();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const project_source = fixture._project_source;
		const files = {
			"a.ts": 'export * from "./b";\nexport * from "./c";\n',
			"b.ts": 'export * from "./a";\n',
			"c.ts": "export class Service {}\n",
		};
		const result = project_source.with_in_memory_project(
			files,
			({ root, context }) => {
				const source_files = new Map(
					context
						.files()
						.filter((source) => source.language === "typescript")
						.map((source) => [source.absolute_path, source.typescript_ast.source_file_node()] as const),
				);
				const source_file_map_cache = new SourceFileMapCache();
				const module_resolver_context = new TypeScriptModuleExportsContext({
					project_root: root,
					source_files: source_file_map_cache.for_map(source_files),
					filesystem_fallback: false,
					source_io: context.source_io(),
					path_adapter: new NodePathAdapter(),
					typescript: dependencies.typescript,
				});
				const resolver = module_resolver_context.module_exports();
				const a = join(root, "a.ts");
				const b = join(root, "b.ts");
				resolver.resolve({ file: a, name: "Service" });
				return resolver.resolve({ file: b, name: "Service" }).file;
			},
			new Map(),
		);
		expect(result).toContain("c.ts");
	});

	test("resolves factory and instance declarations through index.ts", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const project_source = fixture._project_source;
		const files = {
			"pkg/index.ts": 'export { create, service } from "./service";\n',
			"pkg/service.ts": [
				"export class Service {}",
				"export function create(): Service { return new Service(); }",
				"export const service = new Service();",
			].join("\n"),
		};
		const result = project_source.with_in_memory_project(
			files,
			({ root, context }) => {
				const source_files = new Map(
					context
						.files()
						.filter((source) => source.language === "typescript")
						.map((source) => [source.absolute_path, source.typescript_ast.source_file_node()] as const),
				);
				const source_file_map_cache = new SourceFileMapCache();
				const ast_adapter_factory = new TypeScriptAstAdapters();
				const resolver = new TypeScriptSourceExports({
					project_root: root,
					source_files: source_file_map_cache.for_map(source_files),
					filesystem_fallback: false,
					source_io: context.source_io(),
					path_adapter: new NodePathAdapter(),
					ast_adapters: ast_adapter_factory.dependencies(),
				});
				const index_file = join(root, "pkg/index.ts");
				const factory = resolver.resolved_exported_declaration(index_file, "create");
				const instance = resolver.resolved_exported_declaration(index_file, "service");
				return {
					factory: factory.some((node) => ts.isFunctionDeclaration(node)),
					instance: instance.some((node) => ts.isVariableDeclaration(node)),
				};
			},
			new Map(),
		);
		expect(result).toEqual({ factory: true, instance: true });
	});

	test("keeps constructor dependencies for variable-bound class expressions", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const project_source = fixture._project_source;
		const files = {
			"composition.ts": [
				"const B = class {};",
				"class A {",
				"  private b: B;",
				"  constructor() { this.b = new B(); }",
				"}",
			].join("\n"),
		};
		const result = project_source.with_in_memory_project(
			files,
			({ root, context }) => {
				const source_file_map_cache = new SourceFileMapCache();
				const source_files = fixture._project_source.typescript_source_files(context);
				const path = join(root, "composition.ts");
				const ast_adapter_factory = new TypeScriptAstAdapters();
				const composition_model = new CompositionModel({
					project_root: root,
					import_context: {
						root,
						files: new Set([path]),
						resolver: new ProjectSourcePython(root, new PythonImportFileIndex(new NodePathAdapter())),
					},
					source_resolver: source_file_map_cache.for_map(source_files),
					filesystem_fallback: false,
					source_io: context.source_io(),
					path_adapter: new NodePathAdapter(),
					ast_adapters: ast_adapter_factory.dependencies(),
				});
				const graph = composition_model.class_graph(context.files());
				const class_a = graph.classes.get(`${path}:A`);
				if (class_a === undefined) {
					return { dependencies: undefined, expected: `${path}:B` };
				}
				return {
					dependencies: class_a.dependencies,
					expected: `${path}:B`,
				};
			},
			new Map(),
		);

		expect(result.dependencies).toEqual([result.expected]);
	});

	test("keeps class expression bindings distinct when internal names repeat", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const project_source = fixture._project_source;
		const files = {
			"classes.ts": "export const First = class Shared {}; export const Second = class Shared {};",
		};
		const result = project_source.with_in_memory_project(
			files,
			({ root, context }) => {
				const source_file_map_cache = new SourceFileMapCache();
				const source_files = fixture._project_source.typescript_source_files(context);
				const path = join(root, "classes.ts");
				const ast_adapter_factory = new TypeScriptAstAdapters();
				const composition_model_fixture = new CompositionModelFixture(ast_adapter_factory.dependencies());
				const composition_model = composition_model_fixture.create_model({
					project_root: root,
					import_context: {
						root,
						files: new Set([path]),
						resolver: new ProjectSourcePython(root, new PythonImportFileIndex(new NodePathAdapter())),
					},
					source_resolver: source_file_map_cache.for_map(source_files),
					filesystem_fallback: false,
					source_io: context.source_io(),
					path_adapter: new NodePathAdapter(),
				});
				const graph = composition_model.class_graph(context.files());
				const classes = graph.classes_by_file.get(path);
				let names: string[] = [];
				if (classes !== undefined) {
					names = [...classes.keys()];
					names.sort();
				}
				const all_class_names = [...graph.classes.keys()];
				all_class_names.sort();
				return {
					file: path,
					names,
					keys: all_class_names,
				};
			},
			new Map(),
		);

		expect(result.names).toEqual(["First", "Second"]);
		expect(result.keys).toEqual([`${result.file}:First`, `${result.file}:Second`]);
	});

	test("resolves Python classes through __init__.py", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const project_source = fixture._project_source;
		const result = project_source.with_in_memory_project(
			{
				"pkg/__init__.py": "from .service import Service\n",
				"pkg/service.py": "class Service:\n    pass\n",
				"pkg/consumer.py":
					"from . import Service\n\nclass Consumer:\n    def __init__(self):\n        self.service = Service()\n",
			},
			({ root, context, files }) => {
				const source_file_map_cache = new SourceFileMapCache();
				const ast_adapter_factory = new TypeScriptAstAdapters();
				const composition_model_fixture = new CompositionModelFixture(ast_adapter_factory.dependencies());
				const composition_parser = composition_model_fixture.create_model({
					project_root: root,
					import_context: {
						root,
						files: new Set(files),
						resolver: new ProjectSourcePython(root, new PythonImportFileIndex(new NodePathAdapter())),
					},
					source_resolver: source_file_map_cache.for_map(new Map()),
					filesystem_fallback: false,
					source_io: context.source_io(),
					path_adapter: new NodePathAdapter(),
				});
				const graph = composition_parser.class_graph(context.files());
				const consumer = graph.classes.get(`${join(root, "pkg/consumer.py")}:Consumer`);
				if (consumer === undefined) {
					return {
						dependencies: undefined,
						expected_dependency: `${join(root, "pkg/service.py")}:Service`,
					};
				}
				return {
					dependencies: consumer.dependencies,
					expected_dependency: `${join(root, "pkg/service.py")}:Service`,
				};
			},
			new Map(),
		);
		expect(result.dependencies).toContain(result.expected_dependency);
	});

	test("resolves Python package exports from the loaded source snapshot", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const project_source = fixture._project_source;
		const result = project_source.with_in_memory_project(
			{
				"pkg/__init__.py": "from .service import Service\n",
				"pkg/service.py": "class Service:\n    pass\n",
				"pkg/other.py": "class Service:\n    pass\n",
				"pkg/consumer.py":
					"from . import Service\n\nclass Consumer:\n    def __init__(self):\n        self.service = Service()\n",
			},
			({ root, context, files, source_texts }) => {
				source_texts.set(join(root, "pkg/__init__.py"), "from .other import Service\n");
				const source_file_map_cache = new SourceFileMapCache();
				const ast_adapter_factory = new TypeScriptAstAdapters();
				const composition_model_fixture = new CompositionModelFixture(ast_adapter_factory.dependencies());
				const composition_model = composition_model_fixture.create_model({
					project_root: root,
					import_context: {
						root,
						files: new Set(files),
						resolver: new ProjectSourcePython(root, new PythonImportFileIndex(new NodePathAdapter())),
					},
					source_resolver: source_file_map_cache.for_map(new Map()),
					filesystem_fallback: false,
					source_io: context.source_io(),
					path_adapter: new NodePathAdapter(),
				});
				const graph = composition_model.class_graph(context.files());
				const consumer = graph.classes.get(`${join(root, "pkg/consumer.py")}:Consumer`);
				if (consumer === undefined) {
					return { dependencies: undefined, expected: `${join(root, "pkg/service.py")}:Service` };
				}
				return { dependencies: consumer.dependencies, expected: `${join(root, "pkg/service.py")}:Service` };
			},
			new Map(),
		);
		expect(result.dependencies).toContain(result.expected);
	});

	test("resolves Python classes through project-absolute imports", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const project_source = fixture._project_source;
		const result = project_source.with_in_memory_project(
			{
				"pkg/service.py": "class Service:\n    pass\n",
				"pkg/consumer.py":
					"from pkg.service import Service\n\nclass Consumer:\n    def __init__(self):\n        self.service = Service()\n",
			},
			({ root, context, files }) => {
				const source_file_map_cache = new SourceFileMapCache();
				const ast_adapter_factory = new TypeScriptAstAdapters();
				const composition_model_fixture = new CompositionModelFixture(ast_adapter_factory.dependencies());
				const composition_model = composition_model_fixture.create_model({
					project_root: root,
					import_context: {
						root,
						files: new Set(files),
						resolver: new ProjectSourcePython(root, new PythonImportFileIndex(new NodePathAdapter())),
					},
					source_resolver: source_file_map_cache.for_map(new Map()),
					filesystem_fallback: false,
					source_io: context.source_io(),
					path_adapter: new NodePathAdapter(),
				});
				const graph = composition_model.class_graph(context.files());
				const consumer = graph.classes.get(`${join(root, "pkg/consumer.py")}:Consumer`);
				if (consumer === undefined) {
					return {
						dependencies: undefined,
						expected_dependency: `${join(root, "pkg/service.py")}:Service`,
					};
				}
				return {
					dependencies: consumer.dependencies,
					expected_dependency: `${join(root, "pkg/service.py")}:Service`,
				};
			},
			new Map(),
		);
		expect(result.dependencies).toContain(result.expected_dependency);
	});

	test("does not recurse forever through a package self-export", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const project_source = fixture._project_source;
		const result = project_source.with_in_memory_project(
			{
				"pkg/__init__.py": "from . import worker\n",
				"pkg/worker.py": "class Worker:\n    pass\n",
				"consumer.py": "from pkg import worker\n\nclass Consumer:\n    pass\n",
			},
			({ root, context, files }) => {
				const source_file_map_cache = new SourceFileMapCache();
				const ast_adapter_factory = new TypeScriptAstAdapters();
				const composition_model_fixture = new CompositionModelFixture(ast_adapter_factory.dependencies());
				const composition_model = composition_model_fixture.create_model({
					project_root: root,
					import_context: {
						root,
						files: new Set(files),
						resolver: new ProjectSourcePython(root, new PythonImportFileIndex(new NodePathAdapter())),
					},
					source_resolver: source_file_map_cache.for_map(new Map()),
					filesystem_fallback: false,
					source_io: context.source_io(),
					path_adapter: new NodePathAdapter(),
				});
				return composition_model.class_graph(context.files()).classes.size;
			},
			new Map(),
		);
		expect(result).toBe(2);
	});
});
