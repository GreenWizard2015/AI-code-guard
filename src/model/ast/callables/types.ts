import type { SourceFileResolverContract } from "src/core/project-source/types";
import type { TypeScriptStatementSlocContract } from "src/model/protocols";
import type { SyntaxContract } from "src/shared_services_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import type ts from "typescript";

/** Responsibilities: _TypeScript callable data construction_. **/
export type TypeScriptCallableDataOptions = {
	readonly source_file: ts.SourceFile;
	readonly source_resolver: SourceFileResolverContract;
	readonly module_resolver: TypeScriptModuleExportsContract;
	readonly statement_sloc: TypeScriptStatementSlocContract;
	readonly syntax: SyntaxContract;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _boolean alias lookup contract_. **/
export type BooleanTypeAliasLookup = {
	source_file: ts.SourceFile;
	name: string;
};

/** Responsibilities: _boolean alias source declaration_. **/
export type BooleanTypeAliasResolution = {
	source_file: ts.SourceFile;
	declaration: ts.TypeAliasDeclaration;
};
