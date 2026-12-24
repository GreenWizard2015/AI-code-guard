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
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";
import type { SourceContextSetup } from "tests/e2e/core/support/types";

/** Responsibilities: _project context assembly_, _source scenario preparation_. **/
export class ReadyRuleDispatchBoundaryScenario {
	/** Responsibilities: _source record context setup_. **/
	private create_context(
		root: string,
		source_file: string,
		project_files: readonly string[],
		source_texts: Map<string, string>,
	): SourceContextSetup {
		const fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = fixture.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), fixture);
		const file_io = new InMemoryFileIO();
		const context_creator_options = {
			node_runtime_adapter: new NodeRuntimeAdapter(),
			project_context_adapters,
			type_node_adapter: project_context_adapters.typescript_ast_adapters.module_analysis.type_nodes,
			python_ast_parser: test_fixture.python_ast_data(),
			analysis_identity: new ProjectAnalysisIdentity(file_io, new NodeCryptoAdapter(), new NodePathAdapter(), root),
			source_io: new InMemoryProjectSourceIO(source_texts, new NodePathAdapter()),
			file_io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			map_cache: new SourceFileMapCache(),
			registry_constructor: TypeScriptAstNodeObserverRegistry,
		};
		const context_creator = new LintProjectContextCreator(context_creator_options);
		const snapshot = context_creator.snapshot({
			repo_root: root,
			project_files,
			ignore_files: [],
			stage_timer: test_fixture.stage_timer(),
			source_texts,
			in_memory: true,
			configuration_snapshot_complete: false,
		});
		return { context_creator_options, snapshot, project_files, source_texts, root, source_file };
	}

	/** Responsibilities: _TypeScript source context preparation_. **/
	public typescript_source(): SourceContextSetup {
		const root = "/virtual/ready-rule-boundary";
		const file = `${root}/source.ts`;
		const source_texts = new Map([[file, "export const value = 1;\n"]]);
		return this.create_context(root, file, [file], source_texts);
	}

	/** Responsibilities: _ordered multi-language context preparation_. **/
	public multi_language_sources(): SourceContextSetup {
		const root = "/virtual/ready-rule-order";
		const typescript_file = `${root}/source.ts`;
		const python_file = `${root}/source.py`;
		const project_files = [python_file, typescript_file];
		const source_texts = new Map([
			[typescript_file, "export const value = 1;\n"],
			[python_file, "value = 1\n"],
		]);
		return this.create_context(root, typescript_file, project_files, source_texts);
	}
}
