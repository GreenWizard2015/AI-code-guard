import type { AnalyzedCallable } from "src/analysis/metrics/types";
import { SharedParameterAdapter } from "src/analysis/shared_parameter/shared_parameter_adapter";
import { SharedParameterAnalyzer } from "src/analysis/shared_parameter/shared_parameter_analyzer";
import { SharedParameterNeighborIndex } from "src/analysis/shared_parameter/shared_parameter_neighbor_index";
import { SharedParameterReporter } from "src/analysis/shared_parameter/shared_parameter_reporter";
import type { ASTSourceRuleContract, TypeScriptProjectAnalysisContract } from "src/ast_verifier_protocols";
import { TYPESCRIPT_LANGUAGE } from "src/constants";
import { ProjectSourcePython } from "src/core/project-source/project_source_python";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import { MODULE_FUNCTION_KIND } from "src/rules/constants";
import { SharedParameterTypeSources } from "src/rules/shared_parameter_type_sources";
import type { TypeScriptProjectRuleCacheContract } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/types";
import type { LintProjectContextContract } from "src/shared_services_protocols";
import type { LintSourceRecordData } from "src/source_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleSyntaxAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import type {
	ModuleFunctionAnalysis,
	ProjectFunctionAnalysisRequest,
	ProjectTypeSources,
} from "src/typescript_analysis_types";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";

/** Responsibilities: _project module function analysis_, _shared parameter violation reporting_. **/
export class TypeScriptProjectSharedParameterRules implements ASTSourceRuleContract, TypeScriptProjectAnalysisContract {
	private readonly _cache: TypeScriptProjectRuleCacheContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _syntax_adapter: TypeScriptModuleSyntaxAdapterProtocol;

	/** Responsibilities: _project type identity collection_. **/
	private type_sources(
		root: string,
		context: LintProjectContextContract,
		sources: readonly LintSourceRecordData[],
		path_adapter: NodePathAdapterProtocol,
	): ProjectTypeSources {
		const file_paths = sources.map((source) => source.absolute_path);
		const import_context = {
			root,
			files: new Set(file_paths),
			resolver: new ProjectSourcePython(root, new PythonImportFileIndex(path_adapter)),
		};
		const collection = new SharedParameterTypeSources({
			repo_root: root,
			project_files: file_paths,
			context,
			python_import_context: import_context,
			source_map_cache: new SourceFileMapCache(),
			path_adapter,
			ast_adapters: this._ast_adapters,
		});
		return collection.collect();
	}

	/** Responsibilities: _module function analysis_. **/
	private module_function_analysis(request: ProjectFunctionAnalysisRequest): ModuleFunctionAnalysis {
		const { scope, project_types } = request;
		const sources = scope
			.context()
			.files()
			.filter((source) => source.language === TYPESCRIPT_LANGUAGE);
		return {
			sources,
			type_sources: this.type_sources(scope.root(), scope.context(), sources, scope.path_adapter()),
			project_types,
		};
	}

	/** Responsibilities: _project module callable collection_. **/
	private module_function_callables(analysis: ModuleFunctionAnalysis): AnalyzedCallable[] {
		return analysis.sources
			.filter((source) => source.file_name.product())
			.flatMap((source) => {
				const adapter = new SharedParameterAdapter({
					file: source.relative_path,
					kind: MODULE_FUNCTION_KIND,
					nodes: source.normalized_ast.source.functions,
					type_sources: analysis.type_sources,
					project_types: analysis.project_types,
					reference_aliases: source.normalized_ast.references.reference_aliases,
					language: TYPESCRIPT_LANGUAGE,
				});
				return adapter.callables();
			});
	}

	/** Responsibilities: _shared parameter violation reporting_. **/
	private report_shared_parameters(callables: AnalyzedCallable[]): ViolationContract[] {
		const analyzer = new SharedParameterAnalyzer(callables, new SharedParameterNeighborIndex());
		const candidates = analyzer.collect_candidates();
		const reporter = new SharedParameterReporter(candidates);
		return reporter.violations();
	}

	/** Responsibilities: _shared-parameter rule initialization_. **/
	public constructor(cache: TypeScriptProjectRuleCacheContract, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._cache = cache;
		this._ast_adapters = ast_adapters;
		this._syntax_adapter = ast_adapters.typescript.syntax;
	}

	/** Responsibilities: _project source rule activation_. **/
	public active_for(): boolean {
		return true;
	}

	/** Responsibilities: _project source dispatch_. **/
	public verify(parameter_request: TypeScriptNodeVerificationRequest): void {
		if (this._syntax_adapter.source_file(parameter_request.node)) {
			this._cache.append_for_source(parameter_request, this);
		}
	}

	/** Responsibilities: _project shared parameter reporting_. **/
	public collect_project_violations(parameter_request: TypeScriptNodeVerificationRequest): ViolationContract[] {
		const state = parameter_request.context.state();
		const rule_scope = state.project.rule_scope;
		if (!rule_scope.project_scope()) {
			return [];
		}
		return state.analysis.stage_timer.measure("rule.shared-parameter.typescript-module-functions", () => {
			const analysis_request = {
				scope: rule_scope.project_analysis(),
				project_types: state.project.project_names.project_type_names,
			};
			const analysis = this.module_function_analysis(analysis_request);
			const callables = this.module_function_callables(analysis);
			return this.report_shared_parameters(callables);
		});
	}
}
