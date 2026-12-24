import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { LintProjectContextCreator } from "src/core/project-context/lint_project_context_creator";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { TypeScriptAstNodeObserverRegistry } from "src/model/type_script_ast_node_observer_registry";
import { NodePathAdapter } from "src/node_path_adapter";
import { ProjectAnalysisIdentity } from "src/project_analysis_identity";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("coding lint project context source snapshots", () => {
	test("registers prepared TypeScript files with the source resolver", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const path_adapter = new NodePathAdapter();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const root = "/virtual/prepared-source";
		const file = `${root}/source.ts`;
		const file_io = new InMemoryFileIO();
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
		const context = context_factory.lint_context(
			context_factory.snapshot({
				repo_root: root,
				project_files: [file],
				ignore_files: [],
				stage_timer: test_fixture.stage_timer(),
				source_texts: new Map([[file, "export const value = 1;\n"]]),
				in_memory: true,
				configuration_snapshot_complete: false,
			}),
		);

		expect(context.source_record(file).source_resolver.contains_source_file(file)).toBe(true);
	});

	test("shares the prepared TypeScript source file with the AST record", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const path_adapter = new NodePathAdapter();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const root = "/virtual/prepared-source";
		const file = `${root}/source.ts`;
		const file_io = new InMemoryFileIO();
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
		const context = context_factory.lint_context(
			context_factory.snapshot({
				repo_root: root,
				project_files: [file],
				ignore_files: [],
				stage_timer: test_fixture.stage_timer(),
				source_texts: new Map([[file, "export const value = 1;\n"]]),
				in_memory: true,
				configuration_snapshot_complete: false,
			}),
		);
		const record = context.source_record(file);

		expect(record.source_resolver.source_file(file)).toBe(record.typescript_ast.source_file_node());
	});

	test("analyzes the supplied source snapshot without disk access", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const path_adapter = new NodePathAdapter();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const root = "/virtual/source-snapshot";
		const file = `${root}/source.ts`;
		const snapshot = new Map([[file, "export const value = 1;\n"]]);
		const file_io = new InMemoryFileIO();
		const context_factory = new LintProjectContextCreator({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			project_context_adapters,
			type_node_adapter: project_context_adapters.typescript_ast_adapters.module_analysis.type_nodes,
			python_ast_parser: test_fixture.python_ast_data(),
			analysis_identity: new ProjectAnalysisIdentity(file_io, new NodeCryptoAdapter(), path_adapter, process.cwd()),
			source_io: new InMemoryProjectSourceIO(snapshot, path_adapter),
			file_io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			map_cache: new SourceFileMapCache(),
			registry_constructor: TypeScriptAstNodeObserverRegistry,
		});
		const context = context_factory.lint_context(
			context_factory.snapshot({
				repo_root: root,
				project_files: [file],
				ignore_files: [],
				stage_timer: test_fixture.stage_timer(),
				source_texts: snapshot,
				in_memory: true,
				configuration_snapshot_complete: false,
			}),
		);
		const text = context.source_record(file).text;

		expect(text).toBe("export const value = 1;\n");
	});

	test("keeps source record and source access aligned with the captured text", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const path_adapter = new NodePathAdapter();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const root = "/virtual/immutable-source-snapshot";
		const file = `${root}/source.ts`;
		const live_texts = new Map([[file, "export const value = 1;\n"]]);
		const file_io = new InMemoryFileIO();
		const context_factory = new LintProjectContextCreator({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			project_context_adapters,
			type_node_adapter: project_context_adapters.typescript_ast_adapters.module_analysis.type_nodes,
			python_ast_parser: test_fixture.python_ast_data(),
			analysis_identity: new ProjectAnalysisIdentity(file_io, new NodeCryptoAdapter(), path_adapter, process.cwd()),
			source_io: new InMemoryProjectSourceIO(live_texts, path_adapter),
			file_io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			map_cache: new SourceFileMapCache(),
			registry_constructor: TypeScriptAstNodeObserverRegistry,
		});
		const context = context_factory.lint_context(
			context_factory.snapshot({
				repo_root: root,
				project_files: [file],
				ignore_files: [],
				stage_timer: test_fixture.stage_timer(),
				source_texts: new Map(),
				in_memory: false,
				configuration_snapshot_complete: false,
			}),
		);
		live_texts.set(file, "export const value = 2;\n");

		expect([context.source_record(file).text, context.source_io().source_text(file)]).toEqual([
			"export const value = 1;\n",
			"export const value = 1;\n",
		]);
	});
});
