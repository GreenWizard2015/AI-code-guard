import type { ProjectContextAdapters } from "src/core/context/types";
import type { IOContract } from "src/io/protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { PythonAstDataContract } from "src/python_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { TestFixture } from "tests/core/test-fixture";

export type ProjectContextPathInventoryScenarioDependencies = {
	readonly path_adapter: NodePathAdapterProtocol;
	readonly project_context_adapters: ProjectContextAdapters;
	readonly file_io: IOContract;
	readonly test_fixture: TestFixture;
};

export type ProjectTextSnapshotScenarioDependencies = {
	readonly project_context_adapters: ProjectContextAdapters;
	readonly python_ast_parser: PythonAstDataContract;
	readonly source_io: ProjectSourceIOContract;
	readonly file_io: IOContract;
	readonly reporting_root: string;
};

export type ProjectTextSnapshotRequest = {
	readonly repo_root: string;
	readonly project_files: readonly string[];
	readonly source_texts: ReadonlyMap<string, string>;
};
