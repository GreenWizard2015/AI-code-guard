import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { LintProjectContextCreator } from "src/core/project-context/lint_project_context_creator";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { UnusedCode } from "src/core/project-source/unused_code";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { TypeScriptAstNodeObserverRegistry } from "src/model/type_script_ast_node_observer_registry";
import { NodePathAdapter } from "src/node_path_adapter";
import { ProjectAnalysisIdentity } from "src/project_analysis_identity";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("coding lint project context language isolation", () => {
	test("does not activate the Python bridge for a TypeScript-only context", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const path_adapter = new NodePathAdapter();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const root = "/virtual/typescript-only-context";
		const file = `${root}/tools/coding-lint/index.ts`;
		const file_io = new InMemoryFileIO();
		const project_context_adapters = project_context_adapters_1;
		const context_factory = new LintProjectContextCreator({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			project_context_adapters,
			type_node_adapter: project_context_adapters.typescript_ast_adapters.module_analysis.type_nodes,
			python_ast_parser: test_fixture.python_ast_data(),
			analysis_identity: new ProjectAnalysisIdentity(file_io, new NodeCryptoAdapter(), path_adapter, process.cwd()),
			source_io: new InMemoryProjectSourceIO(new Map(), path_adapter),
			file_io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			map_cache: new SourceFileMapCache(),
			registry_constructor: TypeScriptAstNodeObserverRegistry,
		});
		const statistics = test_fixture.with_empty_path(() =>
			context_factory
				.lint_context(
					context_factory.snapshot({
						repo_root: root,
						project_files: [file],
						ignore_files: [],
						stage_timer: test_fixture.stage_timer(),
						source_texts: new Map([[file, "export const value: number = 1;\n"]]),
						in_memory: true,
						configuration_snapshot_complete: false,
					}),
				)
				.statistics(),
		);
		expect(statistics).toEqual({ source_reads: 1, typescript_parses: 1, python_parses: 0, source_records: 1 });
	});

	test("unused-file results are equivalent with the shared context", () => {
		const path_adapter = new NodePathAdapter();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const unused_code = new UnusedCode(
			new PythonImportFileIndex(path_adapter),
			new WorkerUrlPaths(
				(() => {
					const adapter_factory = new TypeScriptAstAdapters();
					const dependencies = adapter_factory.dependencies();
					return dependencies.typescript;
				})(),
			),
		);
		const result = fixture._project_source.with_in_memory_project(
			{
				"tools/coding-lint/index.ts": "export { value } from './dependency';\n",
				"tools/coding-lint/dependency.ts": "export const value = 1;\n",
				"tools/coding-lint/unused.ts": "export const unused = 1;\n",
			},
			({ root, context }) => {
				const adapter_fixture = new ProjectContextAdapterFixture(
					new NodeCryptoAdapter(),
					new NodePathAdapter(),
					new TypeScriptAstAdapters(),
				);
				const project_context_adapters = adapter_fixture.adapters();
				return unused_code.collect_unused_files({
					root,
					source: {
						reporting_root: PROJECT_ROOT,
						context_state: { available: true, value: context },
						entry_files: ["tools/coding-lint/index.ts"],
						path_adapter,
						typescript_ast_adapters: project_context_adapters.typescript_ast_adapters,
					},
				});
			},
			new Map(),
		);
		expect(result.map((item) => item.file())).toEqual(["tools/coding-lint/unused.ts"]);
	});

	test("Python global unused-file collection does not emit TypeScript results", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const path_adapter = new NodePathAdapter();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const unused_code = new UnusedCode(
			new PythonImportFileIndex(path_adapter),
			new WorkerUrlPaths(
				(() => {
					const adapter_factory = new TypeScriptAstAdapters();
					const dependencies = adapter_factory.dependencies();
					return dependencies.typescript;
				})(),
			),
		);
		const result = fixture._project_source.with_in_memory_project(
			{
				"tools/coding-lint/index.py": "from .dependency import value\n",
				"tools/coding-lint/dependency.py": "value = 1\n",
				"tools/coding-lint/unused.py": "unused = 1\n",
				"tools/coding-lint/index.ts": "export { value } from './dependency';\n",
				"tools/coding-lint/dependency.ts": "export const value = 1;\n",
				"tools/coding-lint/unused.ts": "export const unused = 1;\n",
			},
			({ root, context }) =>
				unused_code.unused_python_violations({
					root,
					source: {
						reporting_root: PROJECT_ROOT,
						context_state: { available: true, value: context },
						entry_files: ["tools/coding-lint/index.py", "tools/coding-lint/index.ts"],
						path_adapter,
						typescript_ast_adapters: project_context_adapters.typescript_ast_adapters,
					},
				}),
			new Map(),
		);

		expect(result.map((item) => item.file())).toEqual(["tools/coding-lint/unused.py"]);
	});
});
