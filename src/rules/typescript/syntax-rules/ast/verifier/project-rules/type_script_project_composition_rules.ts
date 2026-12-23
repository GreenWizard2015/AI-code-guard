import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import type { TypeScriptProjectAnalysisContract } from "src/ast_verifier_protocols";
import { TYPESCRIPT_LANGUAGE } from "src/constants";
import { TEST_PATH_SUFFIXES } from "src/constants";
import type { CompositionModelContract } from "src/contracts/protocols/composition_protocols";
import { ProjectSourcePython } from "src/core/project-source/project_source_python";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { CompositionAnalyzer } from "src/linting/composition/composition_analyzer";
import { CompositionModel } from "src/linting/composition/composition_model";
import type { ProjectSourceAnalysisOptionsContract } from "src/project_analysis_types";
import type { ViolationContract } from "src/reporting_protocols";
import type { TypeScriptProjectRuleCacheContract } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/types";
import type { LintSourceRecordData } from "src/source_types";
import { TestPathSyntax } from "src/test_path_syntax";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstNamedDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import { TestPathKind } from "src/types";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";

/** Responsibilities: _composition graph analysis_, _project violation reporting_. **/
export class TypeScriptProjectCompositionRules implements ASTSourceRuleContract, TypeScriptProjectAnalysisContract {
	private readonly _cache: TypeScriptProjectRuleCacheContract;
	private readonly _declarations: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _project composition model_. **/
	private composition_model(
		scope: ProjectSourceAnalysisOptionsContract,
		source: LintSourceRecordData,
	): CompositionModelContract {
		const import_context = {
			root: scope.root(),
			files: new Set(scope.project_files()),
			resolver: new ProjectSourcePython(scope.root(), new PythonImportFileIndex(scope.path_adapter())),
		};
		return new CompositionModel({
			project_root: scope.root(),
			import_context,
			source_resolver: source.source_resolver,
			filesystem_fallback: false,
			source_io: scope.context().source_io(),
			path_adapter: scope.path_adapter(),
			ast_adapters: this._ast_adapters,
		});
	}

	/** Responsibilities: _composition graph violation collection_. **/
	private composition_violations(
		scope: ProjectSourceAnalysisOptionsContract,
		typescript_sources: readonly LintSourceRecordData[],
	): ViolationContract[] {
		const source = typescript_sources.find((item) => item.language === TYPESCRIPT_LANGUAGE);
		if (source === undefined) {
			return [];
		}
		const model = this.composition_model(scope, source);
		const graph = model.class_graph(typescript_sources);
		const analyzer = new CompositionAnalyzer(graph, scope.root());
		return analyzer.violations();
	}

	/** Responsibilities: _production composition source selection_. **/
	private production_files(typescript_sources: readonly LintSourceRecordData[]): Set<string> {
		const test_path_syntax = new TestPathSyntax(TEST_PATH_SUFFIXES);
		return new Set(
			typescript_sources
				.filter((source) => !test_path_syntax.classify(source.relative_path).has(TestPathKind.TestFile))
				.map((source) => source.relative_path),
		);
	}

	/** Responsibilities: _project composition rule initialization_. **/
	public constructor(
		cache: TypeScriptProjectRuleCacheContract,
		declarations: TypeScriptAstNamedDeclarationAdapterProtocol,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._cache = cache;
		this._declarations = declarations;
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _project composition rule activation_. **/
	public active_for(): boolean {
		return true;
	}

	/** Responsibilities: _composition usage reporting_. **/
	public verify(composition_request: TypeScriptNodeVerificationRequest): void {
		if (this._declarations.is_source_file(composition_request.node)) {
			this._cache.append_for_source(composition_request, this);
		}
	}

	/** Responsibilities: _project composition violation collection_. **/
	public collect_project_violations(composition_request: TypeScriptNodeVerificationRequest): ViolationContract[] {
		const rule_scope = composition_request.context.state().project.rule_scope;
		if (!rule_scope.project_scope()) {
			return [];
		}
		const scope = rule_scope.project_analysis();
		const sources = scope.context().files();
		const typescript_sources = sources.filter(
			(source) => source.language === TYPESCRIPT_LANGUAGE && source.file_name.product(),
		);
		const all_violations = this.composition_violations(scope, typescript_sources);
		const production_files = this.production_files(typescript_sources);
		return all_violations.filter((violation) => production_files.has(violation.file()));
	}
}
