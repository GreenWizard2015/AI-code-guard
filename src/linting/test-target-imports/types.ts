import type { SourceFileMapResolverCacheContract } from "src/core/project-source/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TestTargetImport } from "src/types";
import type { PythonImportFileIndexContract } from "src/source_protocols";
import type { LintProjectContextContract } from "src/shared_services_protocols";
import type {
	TestFileOrganizationContract,
} from "src/testing_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

export type CallableDeclarationNameClassifier = (node: ts.Node, identifier: ts.Identifier) => boolean;

/** Responsibilities: _test target organization context_. **/
export type TestTargetOrganizationContext = {
	readonly organization: TestFileOrganizationContract;
};

export type ProjectTestTargetImportPathsOptions = {
	readonly root: string;
	readonly context: LintProjectContextContract;
	readonly map_cache: SourceFileMapResolverCacheContract;
	readonly import_index: PythonImportFileIndexContract;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

export type TestTargetSourceOptions = {
	readonly file: string;
	readonly imports: readonly TestTargetImport[];
	readonly python: boolean;
	readonly project_root: string;
	readonly test_file_organization: TestFileOrganizationContract;
	readonly path_adapter: NodePathAdapterProtocol;
};
