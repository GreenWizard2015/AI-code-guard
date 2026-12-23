import { ImportedHelperFactoryAnalysis } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/imported_helper_factory_analysis";
import { GlobalProcessArgumentAnalysis } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/global_process_argument_analysis";
import type {
	GlobalProcessIdentityLookup,
	GlobalProcessShadowLookup,
	GlobalProcessValueLookup,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/type_script_global_process_argument_analysis_types";
import { TypeScriptIdentityHelperAnalysis } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/type_script_identity_helper_analysis";
import { TypeScriptImportedHelperProcessValueAnalysis } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/type_script_imported_helper_process_value_analysis";
import { TypeScriptProcessGlobalBindingAnalysis } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/type_script_process_global_binding_analysis";
import type { ImportedHelperFactoryAnalysisContract } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/protocols";
import { TypeScriptImportedHelperBindingLookup } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_binding_lookup";
import { TypeScriptImportedHelperUsageIndex } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_usage_index";
import type {
	GlobalProcessArgumentAnalysisContract,
	ImportedHelperProcessSource,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_usage_types";
import type { ProcessValueAnalysisHostContract } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _imported helper usage_, _process argument classification_, _factory return recognition_. **/
export class TypeScriptImportedHelperIntegrationScanner {
	private readonly _binding_lookup: ProcessValueAnalysisHostContract;
	private readonly _process_values: GlobalProcessValueLookup;
	private readonly _identity_arguments: GlobalProcessIdentityLookup;
	private readonly _process_shadowing: GlobalProcessShadowLookup;
	private readonly _global_process: GlobalProcessArgumentAnalysisContract;
	private readonly _factory_analysis: ImportedHelperFactoryAnalysisContract;
	private readonly _process_helper_sources: ReadonlyMap<string, ImportedHelperProcessSource>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _imported helper source inventory_, _process analysis setup_. **/
	public constructor(
		process_helper_sources: ReadonlyMap<string, ImportedHelperProcessSource>,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._ast_adapters = ast_adapters;
		this._typescript = ast_adapters.typescript;
		this._binding_lookup = new TypeScriptImportedHelperBindingLookup(
			(expression, location) => this._process_values.property_key(expression, location),
			this._ast_adapters,
		);
		this._process_values = new TypeScriptImportedHelperProcessValueAnalysis(this._binding_lookup, this._ast_adapters);
		this._identity_arguments = new TypeScriptIdentityHelperAnalysis(this._binding_lookup, this._typescript);
		this._process_shadowing = new TypeScriptProcessGlobalBindingAnalysis(this._binding_lookup, this._typescript);
		this._global_process = new GlobalProcessArgumentAnalysis(
			this._binding_lookup,
			this._process_values,
			this._identity_arguments,
			this._process_shadowing,
			this._typescript,
		);
		this._process_helper_sources = process_helper_sources;
		this._factory_analysis = new ImportedHelperFactoryAnalysis(
			this._binding_lookup,
			process_helper_sources,
			this._typescript,
		);
	}

	/** Responsibilities: _process argument classification_. **/
	/** Responsibilities: _process helper usage_. **/
	public uses_process_helper(scopes: readonly ts.Node[]): boolean {
		const process_names = new Set(this._process_helper_sources.keys());
		if (process_names.size === 0) {
			return false;
		}
		const usage_index = new TypeScriptImportedHelperUsageIndex(
			{
				scopes,
				process_required_names: process_names,
				helper_source_for: (request) => this._factory_analysis.helper_source_for(request),
				factory_returns_helper: (request) => this._factory_analysis.factory_returns_helper(request),
				process_argument: (argument, call) =>
					this._global_process.contains_process({ expression: argument, location: call }),
			},
			this._typescript,
		);
		return usage_index.helper_usage_detected();
	}

	/** Responsibilities: _process helper name inventory_. **/
	public required_helper_names(): ReadonlySet<string> {
		return new Set(this._process_helper_sources.keys());
	}
}
