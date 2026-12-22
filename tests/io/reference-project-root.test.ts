import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { ProjectSourceImports } from "src/core/project-source/imports/project_source_imports";
import { ProjectSourceContextImports } from "src/core/project-source/project_source_context_imports";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TestFixture } from "tests/core/test-fixture";
import { ReferenceProjectRootTestFixture } from "tests/io/reference_project_root_test_fixture";

describe("TypeScript reference project root", () => {
	test("resolves imports against the selected project root", () => {
		const root = "/virtual/typescript-project-root";
		const factory_file = join(root, "src/factory.ts");
		const entry_file = join(root, "entry.ts");
		const factory_text = 'export function create(): string { return "target"; }\n';
		const entry_text = 'import { create } from "factory";\n';
		const source_texts = new Map([
			[factory_file, factory_text],
			[entry_file, entry_text],
		]);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const import_fixture = new ReferenceProjectRootTestFixture({
			source_file_map_cache: new SourceFileMapCache(),
			path_adapter: new NodePathAdapter(),
			ast_adapters,
		});
		const result = import_fixture.imported_file_for({
			project_root: root,
			entry_file,
			entry_text,
			source_texts,
			source_files: new Map([[factory_file, factory_text]]),
		});
		expect(result).toBe(factory_file);
	});

	test("keeps relative imports inside the selected project root", () => {
		const root = "/virtual/typescript-relative-project-root";
		const factory_file = join(root, "src/factory.ts");
		const entry_file = join(root, "entry.ts");
		const factory_text = 'export function create(): string { return "target"; }\n';
		const entry_text = 'import { create } from "./src/factory";\n';
		const source_texts = new Map([
			[factory_file, factory_text],
			[entry_file, entry_text],
		]);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const import_fixture = new ReferenceProjectRootTestFixture({
			source_file_map_cache: new SourceFileMapCache(),
			path_adapter: new NodePathAdapter(),
			ast_adapters,
		});
		const result = import_fixture.imported_file_for({
			project_root: root,
			entry_file,
			entry_text,
			source_texts,
			source_files: new Map([[factory_file, factory_text]]),
		});
		expect(result).toBe(factory_file);
	});

	test("does not resolve a TypeScript import to a Python module", () => {
		const root = "/virtual/typescript-import-language";
		const entry = join(root, "entry.ts");
		const helper = join(root, "helper.py");
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const project_source_imports = new ProjectSourceImports({
			root,
			reporting_root: PROJECT_ROOT,
			source_io: new InMemoryProjectSourceIO(new Map(), new NodePathAdapter()),
			map_cache: new SourceFileMapCache(),
			import_index: new PythonImportFileIndex(new NodePathAdapter()),
			path_adapter: new NodePathAdapter(),
			ast_adapters,
			source_file_adapter: ast_adapters.compiler.source_files,
		});

		expect(project_source_imports.specifier_path(entry, "./helper", new Set([entry, helper]))).toBe("");
	});

	test("maps a configured compiler alias", () => {
		const root = "/virtual/typescript-compiler-path-alias";
		const worker = join(root, "src/domain/worker.ts");
		const entry = join(root, "entry.ts");
		const worker_text = "export const value = 1;\n";
		const entry_text = 'import { value } from "@domain/worker";\n';
		const source_texts = new Map([
			[
				join(root, "tsconfig.json"),
				JSON.stringify({ compilerOptions: { baseUrl: ".", paths: { "@domain/*": ["src/domain/*"] } } }),
			],
			[worker, worker_text],
			[entry, entry_text],
		]);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const import_fixture = new ReferenceProjectRootTestFixture({
			source_file_map_cache: new SourceFileMapCache(),
			path_adapter: new NodePathAdapter(),
			ast_adapters,
		});
		const actual = import_fixture.imported_file_for({
			project_root: root,
			entry_file: entry,
			entry_text,
			source_texts,
			source_files: new Map([[worker, worker_text]]),
		});
		expect(actual).toBe(join("/virtual/typescript-compiler-path-alias", "src/domain/worker.ts"));
	});

	test("leaves a missing compiler alias unresolved", () => {
		const root = "/virtual/typescript-compiler-path-alias";
		const worker = join(root, "src/domain/worker.ts");
		const entry = join(root, "entry.ts");
		const worker_text = "export const value = 1;\n";
		const entry_text = 'import { value } from "@missing/worker";\n';
		const source_texts = new Map([
			[
				join(root, "tsconfig.json"),
				JSON.stringify({ compilerOptions: { baseUrl: ".", paths: { "@domain/*": ["src/domain/*"] } } }),
			],
			[worker, worker_text],
			[entry, entry_text],
		]);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const import_fixture = new ReferenceProjectRootTestFixture({
			source_file_map_cache: new SourceFileMapCache(),
			path_adapter: new NodePathAdapter(),
			ast_adapters,
		});
		const actual = import_fixture.imported_file_for({
			project_root: root,
			entry_file: entry,
			entry_text,
			source_texts,
			source_files: new Map([[worker, worker_text]]),
		});
		expect(actual).toBe("");
	});

	test("resolves compiler path aliases from a shared source context", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const result = fixture._project_source.with_in_memory_project(
			{
				"src/domain/worker.ts": ['export class Worker { public value(): string { return "ok"; } }', ""].join("\n"),
				"entry.ts": ['import { Worker } from "@domain/worker";', "new Worker();", ""].join("\n"),
			},
			({ root, context, files, source_texts }) => {
				const adapter_factory = new TypeScriptAstAdapters();
				const ast_adapters = adapter_factory.dependencies();
				const entry = join(root, "entry.ts");
				const worker = join(root, "src/domain/worker.ts");
				source_texts.set(
					join(root, "tsconfig.json"),
					JSON.stringify({ compilerOptions: { baseUrl: ".", paths: { "@domain/*": ["src/domain/*"] } } }),
				);
				const project_imports = new ProjectSourceContextImports({
					root,
					context,
					source_io: new InMemoryProjectSourceIO(source_texts, new NodePathAdapter()),
					map_cache: new SourceFileMapCache(),
					import_index: new PythonImportFileIndex(new NodePathAdapter()),
					path_adapter: new NodePathAdapter(),
					ast_adapters,
				});
				return {
					files: files.length,
					actual: project_imports.resolve(entry, "@domain/worker").path(),
					expected: worker,
				};
			},
			new Map(),
		);

		expect(result).toEqual({ files: 2, actual: result.expected, expected: result.expected });
	});

	test("resolves imported declarations from the imported module", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const result = fixture._project_source.with_in_memory_project(
			{
				"src/domain/worker.ts": ['export class Worker { public value(): string { return "ok"; } }', ""].join("\n"),
				"entry.ts": ['import { Worker } from "@domain/worker";', "new Worker();", ""].join("\n"),
			},
			({ root, context, source_texts }) => {
				const adapter_factory = new TypeScriptAstAdapters();
				const ast_adapters = adapter_factory.dependencies();
				source_texts.set(
					join(root, "tsconfig.json"),
					JSON.stringify({ compilerOptions: { baseUrl: ".", paths: { "@domain/*": ["src/domain/*"] } } }),
				);
				const worker = join(root, "src/domain/worker.ts");
				const imports = new ProjectSourceContextImports({
					root,
					context,
					source_io: new InMemoryProjectSourceIO(source_texts, new NodePathAdapter()),
					map_cache: new SourceFileMapCache(),
					import_index: new PythonImportFileIndex(new NodePathAdapter()),
					path_adapter: new NodePathAdapter(),
					ast_adapters,
				});
				return {
					actual: imports.resolve(join(root, "entry.ts"), "@domain/worker").declaration_path("Worker"),
					expected: worker,
				};
			},
			new Map(),
		);

		expect(result.actual).toBe(result.expected);
	});
});
