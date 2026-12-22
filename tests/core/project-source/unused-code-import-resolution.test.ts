import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { resolve } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { ProjectSourceScanner } from "src/core/project-source/project_source_scanner";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { UnusedCode } from "src/core/project-source/unused_code";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("unused code import resolution", () => {
	test("counts a top-level literal dynamic import as a file reference", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const project = fixture._project_source.source_scanner_fixture(
			{
				"main.ts": 'export const worker = import("./worker");\n',
				"worker.ts": "export const value = 1;\n",
			},
			["main.ts"],
		);
		const unused_code = new UnusedCode(
			new PythonImportFileIndex(new NodePathAdapter()),
			new WorkerUrlPaths(
				(() => {
					const adapter_factory = new TypeScriptAstAdapters();
					const dependencies = adapter_factory.dependencies();
					return dependencies.typescript;
				})(),
			),
		);
		const violations = unused_code.collect_scanner_violations(project.root, project.scanner, project.files);

		expect(violations).toEqual([]);
	});

	test("counts a function-local literal dynamic import as a file reference", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const project = fixture._project_source.source_scanner_fixture(
			{
				"main.ts": 'export async function load() { return import("./worker"); }\n',
				"worker.ts": "export const value = 1;\n",
			},
			["main.ts"],
		);
		const unused_code = new UnusedCode(
			new PythonImportFileIndex(new NodePathAdapter()),
			new WorkerUrlPaths(
				(() => {
					const adapter_factory = new TypeScriptAstAdapters();
					const dependencies = adapter_factory.dependencies();
					return dependencies.typescript;
				})(),
			),
		);
		const violations = unused_code.collect_scanner_violations(project.root, project.scanner, project.files);

		expect(violations).toEqual([]);
	});

	test("resolves TypeScript imports from the prepared context snapshot", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const project = fixture._project_source.with_in_memory_project(
			{
				"main.ts": 'import { value } from "./value";\nexport const result = value;\n',
				"value.ts": "export const value = 1;\n",
			},
			({ root, context, files }) => ({ root, context, files }),
			new Map(),
		);
		const scanner = new ProjectSourceScanner(
			project.root,
			{
				reporting_root: PROJECT_ROOT,
				context_state: { available: true, value: project.context },
				entry_files: [],
				path_adapter: new NodePathAdapter(),
				typescript_ast_adapters: project_context_adapters.typescript_ast_adapters,
			},
			new SourceFileMapCache(),
			new PythonImportFileIndex(new NodePathAdapter()),
			new WorkerUrlPaths(
				(() => {
					const adapter_factory = new TypeScriptAstAdapters();
					const dependencies = adapter_factory.dependencies();
					return dependencies.typescript;
				})(),
			),
		);
		const main = resolve(project.root, "main.ts");
		const value = resolve(project.root, "value.ts");
		const result = [...scanner.imports(main, new Set([main, value])).resolved_targets()];

		expect(result).toEqual([expect.stringMatching(/\/value\.ts$/u)]);
	});

	test("returns resolved and unresolved imports from one source analysis", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const project = fixture._project_source.with_in_memory_project(
			{
				"main.ts": 'import { value } from "./value"; import "./missing"; export { value };\n',
				"value.ts": "export const value = 1;\n",
			},
			({ root, context, files }) => ({
				root,
				files,
				scanner: new ProjectSourceScanner(
					root,
					{
						reporting_root: PROJECT_ROOT,
						context_state: { available: true, value: context },
						entry_files: [],
						path_adapter: new NodePathAdapter(),
						typescript_ast_adapters: project_context_adapters.typescript_ast_adapters,
					},
					new SourceFileMapCache(),
					new PythonImportFileIndex(new NodePathAdapter()),
					new WorkerUrlPaths(
						(() => {
							const adapter_factory = new TypeScriptAstAdapters();
							const dependencies = adapter_factory.dependencies();
							return dependencies.typescript;
						})(),
					),
				),
			}),
			new Map(),
		);
		const importer = resolve(project.root, "main.ts");
		const value = resolve(project.root, "value.ts");
		const analysis = project.scanner.imports(importer, new Set(project.files));

		expect({ resolved: [...analysis.resolved_targets()], unresolved: [...analysis.unresolved_specifiers()] }).toEqual({
			resolved: [value],
			unresolved: ["./missing"],
		});
	});

	test("tries later snapshot candidates when an earlier disk candidate is excluded", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const project = fixture._project_source.with_in_memory_project(
			{
				"main.ts": 'import { value } from "./value";\nexport const result = value;\n',
				"value.tsx": "export const value = 1;\n",
			},
			({ root, context, files }) => ({ root, context, files }),
			new Map(),
		);
		const scanner = new ProjectSourceScanner(
			project.root,
			{
				reporting_root: PROJECT_ROOT,
				context_state: { available: true, value: project.context },
				entry_files: [],
				path_adapter: new NodePathAdapter(),
				typescript_ast_adapters: project_context_adapters.typescript_ast_adapters,
			},
			new SourceFileMapCache(),
			new PythonImportFileIndex(new NodePathAdapter()),
			new WorkerUrlPaths(
				(() => {
					const adapter_factory = new TypeScriptAstAdapters();
					const dependencies = adapter_factory.dependencies();
					return dependencies.typescript;
				})(),
			),
		);
		const main = resolve(project.root, "main.ts");
		const value = resolve(project.root, "value.tsx");
		const result = [...scanner.imports(main, new Set([main, value])).resolved_targets()];

		expect(result).toEqual([expect.stringMatching(/\/value\.tsx$/u)]);
	});
});
