import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { describe, expect, test } from "@jest/globals";
import { ProjectSourceScanner } from "src/core/project-source/project_source_scanner";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { CallableSourceImportScope } from "src/linting/orchestration/runtime/global-analysis/callable-usage/ownership/callable_source_import_scope";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { TestFixture } from "tests/core/test-fixture";

describe("callable source import scope", () => {
	test("reuses the prepared Python source record", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const actual = fixture._project_source.with_in_memory_project(
			{
				"pkg/service.py": "class Service:\n    pass\n",
				"pkg/consumer.py": "from pkg.service import Service\n\nclass Consumer:\n    pass\n",
			},
			({ root, context, files: paths, source_texts }) => {
				const consumer = `${root}/pkg/consumer.py`;
				source_texts.set(consumer, "class Consumer:\n    pass\n");
				const adapter_set = new TypeScriptAstAdapters();
				const typescript_ast_adapters = adapter_set.dependencies();
				const scanner = new ProjectSourceScanner(
					root,
					{
						reporting_root: PROJECT_ROOT,
						context_state: { available: true, value: context },
						entry_files: [],
						path_adapter: new NodePathAdapter(),
						typescript_ast_adapters,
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
				const scope = new CallableSourceImportScope(paths, scanner);
				return { root, imports: [...scope.imports_for(consumer)] };
			},
			new Map(),
		);
		expect(actual.imports).toEqual([`${actual.root}/pkg/service.py`]);
	});

	test("reuses the prepared TypeScript source record", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const actual = fixture._project_source.with_in_memory_project(
			{
				"service.ts": "export class Service {}\n",
				"consumer.ts": 'import { Service } from "./service";\nexport class Consumer {}\n',
			},
			({ root, context, files: paths, source_texts }) => {
				const consumer = `${root}/consumer.ts`;
				source_texts.set(consumer, "export class Consumer {}\n");
				const adapter_set = new TypeScriptAstAdapters();
				const typescript_ast_adapters = adapter_set.dependencies();
				const scanner = new ProjectSourceScanner(
					root,
					{
						reporting_root: PROJECT_ROOT,
						context_state: { available: true, value: context },
						entry_files: [],
						path_adapter: new NodePathAdapter(),
						typescript_ast_adapters,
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
				const scope = new CallableSourceImportScope(paths, scanner);
				return { root, imports: [...scope.imports_for(consumer)] };
			},
			new Map(),
		);
		expect(actual.imports).toEqual([`${actual.root}/service.ts`]);
	});
});
