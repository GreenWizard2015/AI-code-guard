import type { SourceFileMapResolverCacheContract } from "src/core/project-source/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { TypeScriptStoredBindAliasContract } from "src/parser/analysis/protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type {
	TypeScriptExpressionAliasesContract,
	TypeScriptObjectAliasDeclarationIndexContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _imported function alias resolution dependencies_. **/
export type TypeScriptImportedFunctionAliasesOptions = {
	readonly project_root: string;
	readonly source_files: ReadonlyMap<string, ts.SourceFile>;
	readonly filesystem_fallback: boolean;
	readonly source_io: ProjectSourceIOContract;
	readonly map_cache: SourceFileMapResolverCacheContract;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _call expression inspection dependencies_. **/
export type TypeScriptCallExpressionInspectorOptions = {
	readonly declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	readonly stored_bind_aliases: TypeScriptStoredBindAliasContract;
	readonly static_expression_values: StaticExpressionValuesContract;
	readonly expression_aliases: TypeScriptExpressionAliasesContract;
	readonly expression_names: ExpressionNamesContract;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};
