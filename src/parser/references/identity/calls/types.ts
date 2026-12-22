import type { SourceFileResolverContract } from "src/core/project-source/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { TypeScriptCallReturnAnalysisContract } from "src/typescript_analysis_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _call return ownership inputs_. **/
export type TypeScriptCallReturnsOptions = {
	readonly source_file: ts.SourceFile;
	readonly aliases: ReadonlyMap<string, string>;
	readonly project_root: string;
	readonly source_files: SourceFileResolverContract;
	readonly source_io: ProjectSourceIOContract;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly call_return_analysis: TypeScriptCallReturnAnalysisContract;
};

/** Responsibilities: _imported callable owner resolution inputs_. **/
export type TypeScriptImportedCallOwnersOptions = {
	readonly source_file: ts.SourceFile;
	readonly project_root: string;
	readonly source_files: SourceFileResolverContract;
	readonly source_io: ProjectSourceIOContract;
	readonly call_return_analysis: TypeScriptCallReturnAnalysisContract;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};
