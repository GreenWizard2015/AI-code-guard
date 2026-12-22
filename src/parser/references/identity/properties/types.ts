import type { SourceFileResolverContract } from "src/core/project-source/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _imported property ownership options_. **/
export type TypeScriptImportedPropertyOwnerInput = {
	readonly source_file: ts.SourceFile;
	readonly project_root: string;
	readonly source_files: SourceFileResolverContract;
	readonly source_io: ProjectSourceIOContract;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _property type lookup options_. **/
export type TypeScriptPropertyTypeLookupInput = {
	readonly source_files: SourceFileResolverContract;
	readonly declaration_name: string;
	readonly property_name: string;
	readonly callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	readonly members: TypeScriptAstMemberDeclarationAdapterProtocol;
	readonly named: TypeScriptAstNamedDeclarationAdapterProtocol;
	readonly types: TypeScriptAstTypeNodeAdapterProtocol;
};
