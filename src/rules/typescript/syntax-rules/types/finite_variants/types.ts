import type {
	FiniteVariantMembers,
	FiniteVariantSwitchSourceAnalysisContract,
} from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _switch fallback analysis inputs_. **/
export type FiniteVariantFallbackOptions = {
	readonly node: ts.SwitchStatement;
	readonly source_analysis: FiniteVariantSwitchSourceAnalysisContract;
	readonly source_members: FiniteVariantMembers;
	readonly target_members: FiniteVariantMembers;
	readonly discriminants_by_type: ReadonlyMap<string, string>;
	readonly typescript: TypeScriptModuleAdapterDependencies;
};
