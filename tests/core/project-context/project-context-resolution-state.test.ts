import { describe, expect, test } from "@jest/globals";
import { TYPESCRIPT_CONFIG_FILE } from "src/constants";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { LintProjectContextCreator } from "src/core/project-context/lint_project_context_creator";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { TypeScriptProjectResolution } from "src/focused/type_module_resolution/type_script_project_resolution";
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

describe("coding lint project context resolution snapshots", () => {
	test("freezes TypeScript resolution configuration", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const path_adapter = new NodePathAdapter();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const root = "/virtual/immutable-resolution-snapshot";
		const file = `${root}/source.ts`;
		const config_file = `${root}/${TYPESCRIPT_CONFIG_FILE}`;
		const live_texts = new Map([
			[file, "export const value = 1;\n"],
			[config_file, '{ "compilerOptions": { "paths": { "@/*": ["src/*"] } } }\n'],
		]);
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
		live_texts.set(config_file, "{}\n");

		expect(context.source_io().source_text(config_file)).toBe(
			'{ "compilerOptions": { "paths": { "@/*": ["src/*"] } } }\n',
		);
	});

	test("captures TypeScript configs inherited from outside the project root", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const path_adapter = new NodePathAdapter();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const root = "/virtual/inherited-config-snapshot";
		const file = `${root}/src/main.ts`;
		const inherited = "/virtual/shared/tsconfig.base.json";
		const live_texts = new Map([
			[`${root}/tsconfig.json`, '{"extends":"../shared/tsconfig.base.json"}\n'],
			[inherited, '{"compilerOptions":{"paths":{"@shared/*":["shared/*"]}}}\n'],
			[file, 'import { Value } from "@shared/value";\n'],
			["/virtual/shared/shared/value.ts", "export class Value {}\n"],
		]);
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
		expect({
			config_captured: context.source_io().source_available(inherited),
			config_text: context.source_io().source_text(inherited),
		}).toEqual({
			config_captured: true,
			config_text: '{"compilerOptions":{"paths":{"@shared/*":["shared/*"]}}}\n',
		});
	});

	test("resolves paths from TypeScript configs inherited from outside the project root", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const path_adapter = new NodePathAdapter();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const root = "/virtual/inherited-config-snapshot";
		const file = `${root}/src/main.ts`;
		const inherited = "/virtual/shared/tsconfig.base.json";
		const live_texts = new Map([
			[`${root}/tsconfig.json`, '{"extends":"../shared/tsconfig.base.json"}\n'],
			[inherited, '{"compilerOptions":{"paths":{"@shared/*":["shared/*"]}}}\n'],
			[file, 'import { Value } from "@shared/value";\n'],
			["/virtual/shared/shared/value.ts", "export class Value {}\n"],
		]);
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
		const project_resolution = new TypeScriptProjectResolution(
			root,
			context.source_io(),
			path_adapter,
			project_context_adapters.typescript_ast_adapters.typescript,
		);

		expect(project_resolution.resolution().non_relative_bases("@shared/value")).toEqual([
			"/virtual/shared/shared/value",
			"/virtual/shared/@shared/value",
		]);
	});
});
