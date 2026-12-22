import type { Context } from "node:vm";
import type { TypeScriptExampleModuleCatalogContract } from "documentation_validation/protocols";
import type { DocumentationTestResult } from "documentation_validation/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";

export type TypeScriptExampleModuleRuntimeOptions = {
	readonly source_files: ReadonlyMap<string, string>;
	readonly module_catalog: TypeScriptExampleModuleCatalogContract;
	readonly context: Context;
	readonly execution_timeout_ms: number;
	readonly vm_adapter: TypeScriptExampleVmAdapterProtocol;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _VM script execution_. **/
export type TypeScriptExampleVmExecutionOptions = {
	readonly filename: string;
	readonly timeout: number;
};

export type TypeScriptExampleVmScriptExecutionRequest = {
	readonly script: string;
	readonly context: Context;
	readonly options: TypeScriptExampleVmExecutionOptions;
};

export type DocumentationAssertionComparisonRequest<TActual, TExpected> = {
	readonly operation: DocumentationAssertionOperation;
	readonly actual: TActual;
	readonly expected: TExpected;
	readonly message: string;
};

export type DocumentationAssertionOperation = "strict_equal" | "deep_strict_equal" | "not_strict_equal";

/** Responsibilities: _VM script execution_, _test callback execution_. **/
export interface TypeScriptExampleVmAdapterProtocol {
	context(): Context;
	module_execution_error(request: TypeScriptExampleVmScriptExecutionRequest): string;
	run_registered_tests(context: Context): DocumentationTestResult;
}
