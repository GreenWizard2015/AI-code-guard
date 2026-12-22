import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { describe, expect, test } from "@jest/globals";
import { ProjectSourceScanner } from "src/core/project-source/project_source_scanner";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { TestFixture } from "tests/core/test-fixture";
import ts from "typescript";

describe("project source scanner dependency boundary", () => {
	test("discovers source files from the supplied project snapshot", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const discovered_files = fixture._project_source.with_in_memory_project(
			{ "tools/coding-lint/entry.ts": "export const entry = true;\n" },
			({ root, context }) => {
				const ast_adapter_factory = new TypeScriptAstAdapters();
				const ast_adapters = ast_adapter_factory.dependencies();
				const scanner = new ProjectSourceScanner(
					root,
					{
						reporting_root: PROJECT_ROOT,
						context_state: { available: false, value: context },
						entry_files: [],
						typescript_ast_adapters: ast_adapters,
						path_adapter: new NodePathAdapter(),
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

	test("keeps lint runtime out of the project scanner module", () => {
		const file_io = new NodeFileIO(PROJECT_ROOT);
		const source_file = file_io.file("src/core/project-source/project_source_scanner.ts");
		const source_text = source_file.file_text();
		const compiled = ts.transpileModule(source_text, {
			compilerOptions: { module: ts.ModuleKind.CommonJS },
		}).outputText;
		const imports_lint_runtime_entry = compiled.includes(
			"src/linting/orchestration/runtime/global-rules/project_source_entry",
		);

		expect({ imports_lint_runtime_entry }).toEqual({ imports_lint_runtime_entry: false });
	});
});
