import { TypeScriptRuleContext } from "src/linting/type_script_rule_context";
import type { RuleContextContract, TypeScriptRuleScopeContract } from "src/linting/types";
import { AstPropertyBindingIndex } from "src/model/ast/ast_property_binding_index";
import { AstPropertySourceIndexCache } from "src/model/ast/ast_property_source_index_cache";
import type { ProjectNames } from "src/project_analysis_types";
import type { ProjectSourceAnalysisOptionsContract } from "src/project_analysis_types";
import type { ViolationContract } from "src/reporting_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { LintSourceRecordData } from "src/source_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleResolverContract } from "src/type_script_module_protocols";
import type { NormalizedAstFile } from "src/types";
import type { AstLanguage } from "src/types";

/** Responsibilities: _file source selection_, _source rule context_. **/
export class TypeScriptSourceRuleRuntime implements TypeScriptRuleScopeContract {
	private readonly _source: LintSourceRecordData;
	private readonly _source_records: readonly LintSourceRecordData[];
	private readonly _project_names: ProjectNames;
	private readonly _module_resolver: TypeScriptModuleResolverContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _source runtime initialization_. **/
	public constructor(
		source: LintSourceRecordData,
		project_names: ProjectNames,
		module_resolver: TypeScriptModuleResolverContract,
		source_records: readonly LintSourceRecordData[],
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._source = source;
		this._source_records = source_records;
		this._project_names = project_names;
		this._module_resolver = module_resolver;
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _file scope classification_. **/
	public project_scope(): boolean {
		return false;
	}

	/** Responsibilities: _invalid project analysis access_. **/
	public project_analysis(): ProjectSourceAnalysisOptionsContract {
		throw new Error("File-scoped TypeScript rule runtime has no project analysis.");
	}

	/** Responsibilities: _file source selection_. **/
	public source_files(language: AstLanguage): readonly LintSourceRecordData[] {
		return this._source_records.filter((source) => source.language === language);
	}

	/** Responsibilities: _source rule context creation_. **/
	public context_for_source(
		violations: ViolationContract[],
		normalized_ast: NormalizedAstFile,
		stage_timer: LintStageTimerContract,
	): RuleContextContract {
		const source = this._source;
		const context_options = {
			stage_timer,
			normalized_ast,
			project_names: this._project_names,
			rule_scope: this,
			source_resolver: source.source_resolver,
			module_exports: this._module_resolver,
			source_index: new AstPropertySourceIndexCache(
				new AstPropertyBindingIndex(this._ast_adapters),
				this._ast_adapters.declarations.named,
			),
			traversal: source.traversal,
			precomputed_rule_results: source.precomputed_rule_results,
		};
		return new TypeScriptRuleContext(
			violations,
			source.file_name.value(),
			source.typescript_ast.source_file_node(),
			context_options,
		);
	}
}
