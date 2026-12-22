import type { SourceFileMapResolverCacheContract } from "src/core/project-source/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { LintProjectContextContract } from "src/shared_services_protocols";
import type { PythonProjectImportContext } from "src/source_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { NormalizedAstFile } from "src/types";
import type ts from "typescript";

/** Responsibilities: _shared parameter source indexing options_. **/
export type SharedParameterTypeSourcesOptions = {
	readonly repo_root: string;
	readonly project_files: readonly string[];
	readonly context: LintProjectContextContract;
	readonly python_import_context: PythonProjectImportContext;
	readonly source_map_cache: SourceFileMapResolverCacheContract;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _singleton diagnostic collection options_. **/
export type SingletonCollectorOptions = {
	readonly file: string;
	readonly local_class_names: ReadonlySet<string>;
	readonly normalized_ast: NormalizedAstFile;
	readonly source_file: ts.SourceFile;
	readonly expression_names: ExpressionNamesContract;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};
