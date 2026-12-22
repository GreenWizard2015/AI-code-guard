import type { SourceFileMapResolverCacheContract } from "src/core/project-source/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { LintProjectContextContract } from "src/shared_services_protocols";
import type { ProjectSourceIOContract, PythonImportFileIndexContract } from "src/source_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptWorkerSourceFileAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { AstPythonImport } from "src/types";

/** Responsibilities: _project source import collection dependencies_. **/
export type ProjectSourceImportsOptions = {
	readonly root: string;
	readonly reporting_root: string;
	readonly source_io: ProjectSourceIOContract;
	readonly map_cache: SourceFileMapResolverCacheContract;
	readonly import_index: PythonImportFileIndexContract;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
	readonly source_file_adapter: TypeScriptWorkerSourceFileAdapterProtocol;
};

/** Responsibilities: _context-bound source import dependencies_. **/
export type ProjectSourceContextImportsOptions = {
	readonly root: string;
	readonly context: LintProjectContextContract;
	readonly source_io: ProjectSourceIOContract;
	readonly map_cache: SourceFileMapResolverCacheContract;
	readonly import_index: PythonImportFileIndexContract;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _Python source file identity_. **/
export type PythonSourceFile = {
	readonly path: string;
};

/** Responsibilities: _Python source AST request_. **/
export type PythonSourceAstRequest = {
	readonly file: PythonSourceFile;
};

/** Responsibilities: _Python import specifier request_. **/
export type PythonImportSpecifierRequest = {
	readonly file: PythonSourceFile;
	readonly project_source_paths: Set<string>;
};

/** Responsibilities: _Python import specifier expansion_. **/
export type PythonImportSpecifierExpansion = {
	readonly file: PythonSourceFile;
	readonly project_source_paths: Set<string>;
	readonly imports: readonly AstPythonImport[];
	readonly specifiers: string[];
};
