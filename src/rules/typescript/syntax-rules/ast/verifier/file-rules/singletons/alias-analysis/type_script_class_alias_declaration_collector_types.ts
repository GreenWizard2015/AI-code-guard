import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptArrayDestructuredAliasesContract,
	TypeScriptDestructuredAliasesContract,
} from "src/typescript_analysis_protocols";
import type { TypeScriptNamespaceAliasesContract } from "src/typescript_runtime_protocols";

export type TypeScriptClassAliasDeclarationCollectorRequest = {
	readonly names: Set<string>;
	readonly expression_names: ExpressionNamesContract;
	readonly namespace_aliases: TypeScriptNamespaceAliasesContract;
	readonly destructured_aliases: TypeScriptDestructuredAliasesContract;
	readonly array_destructured_aliases: TypeScriptArrayDestructuredAliasesContract;
	readonly typescript: TypeScriptModuleAdapterDependencies;
};
