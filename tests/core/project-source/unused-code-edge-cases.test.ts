import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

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

describe("unused code edge cases", () => {
	test("scans in-memory project sources through the production scanner", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const discovered_files = fixture._project_source.with_in_memory_project(
			{ "tools/coding-lint/entry.ts": "export const entry = true;\n" },
			({ root, context }) => {
				const adapter_fixture = new ProjectContextAdapterFixture(
					new NodeCryptoAdapter(),
					new NodePathAdapter(),
					new TypeScriptAstAdapters(),
				);
				const project_context_adapters = adapter_fixture.adapters();
				const scanner = new ProjectSourceScanner(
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
				);
				return scanner.files();
			},
			new Map(),
		);
		expect(discovered_files.map((file) => file.split("/").at(-1))).toEqual(["entry.ts"]);
	});

	test("reports an unreachable importer and its dependency as unused", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const project = fixture._project_source.with_in_memory_project(
			{
				"tools/coding-lint/index.ts": "export const entry = 1;\n",
				"tools/coding-lint/importer.ts": "export { value } from './dependency';\n",
				"tools/coding-lint/dependency.ts": "export const value = 1;\n",
			},
			({ root, context }) => {
				const adapter_fixture = new ProjectContextAdapterFixture(
					new NodeCryptoAdapter(),
					new NodePathAdapter(),
					new TypeScriptAstAdapters(),
				);
				const project_context_adapters = adapter_fixture.adapters();
				const scanner = new ProjectSourceScanner(
					root,
					{
						reporting_root: PROJECT_ROOT,
						context_state: { available: true, value: context },
						entry_files: ["tools/coding-lint/index.ts"],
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
				return { root, scanner, files: scanner.files() };
			},
			new Map(),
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
		expect(violations.map((violation) => violation.file())).toEqual([
			"tools/coding-lint/importer.ts",
			"tools/coding-lint/dependency.ts",
		]);
	});

	test("reports unresolved relative imports", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const project = fixture._project_source.with_in_memory_project(
			{ "tools/coding-lint/index.ts": "import './deleted-module';\n" },
			({ root, context }) => {
				const adapter_fixture = new ProjectContextAdapterFixture(
					new NodeCryptoAdapter(),
					new NodePathAdapter(),
					new TypeScriptAstAdapters(),
				);
				const project_context_adapters = adapter_fixture.adapters();
				const scanner = new ProjectSourceScanner(
					root,
					{
						reporting_root: PROJECT_ROOT,
						context_state: { available: true, value: context },
						entry_files: ["tools/coding-lint/index.ts"],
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
				return { root, scanner, files: scanner.files() };
			},
			new Map(),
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
		expect(violations.map((item) => ({ file: item.file(), rule_id: item.rule_id(), message: item.message() }))).toEqual(
			[
				{
					file: "tools/coding-lint/index.ts",
					rule_id: "missing-import",
					message: "Relative import cannot be resolved: ./deleted-module",
				},
			],
		);
	});
});
