import type { ASTVerifierRegistryContract } from "src/ast_verifier_protocols";
import { ASTVerifierRegistry } from "src/ast_verifier_registry";
import type { FileLintAnalysisOptionsContract } from "src/core/lint-analysis/types";
import type { SourceFileMapResolverCacheContract } from "src/core/project-source/types";
import { PythonClassDeclarationsIndex } from "src/linting/orchestration/runtime/python/class-ownership/python_class_declarations_index";
import type { FileLinterOptions } from "src/model_types";
import { Syntax } from "src/parser/analysis/syntax";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import type { ProjectNames } from "src/project_analysis_types";
import { TypeScriptArrayStateRules } from "src/rules/typescript/syntax-rules/types/array_state/type_script_array_state_rules";

/** Responsibilities: _project name selection_, _ignored source configuration_. **/
export class FileLinterConfiguration {
	private readonly _analysis: FileLintAnalysisOptionsContract;

	/** Responsibilities: _ignored source registry_. **/
	private ignored_source_registry(): ASTVerifierRegistryContract {
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), this._analysis.typescript_ast_adapters()),
			this._analysis.registry_constructor(),
			this._analysis.typescript_ast_adapters(),
			this._analysis.path_adapter(),
		);
		registry.initialize_ignored_source();
		return registry;
	}

	/** Responsibilities: _linter configuration initialization_. **/
	public constructor(analysis: FileLintAnalysisOptionsContract) {
		this._analysis = analysis;
	}

	/** Responsibilities: _project name selection_. **/
	public project_names(): ProjectNames {
		const names = this._analysis.names();
		return {
			project_class_names: names.project_class_names,
			python_class_names: names.python_class_names,
			typescript_class_names: names.typescript_class_names,
			project_protocol_names: names.project_protocol_names,
			project_interface_names: names.project_interface_names,
			project_type_names: names.project_type_names,
			project_alias_names: names.project_alias_names,
			project_contract_names: names.project_contract_names,
			typescript_type_names: names.typescript_type_names,
			typescript_alias_names: names.typescript_alias_names,
		};
	}

	/** Responsibilities: _file linter options_. **/
	public options(map_cache: SourceFileMapResolverCacheContract): FileLinterOptions {
		const state = this._analysis.state();
		const file_io = this._analysis.file_io();
		const stage_timer = this._analysis.stage_timer();
		return {
			project: {
				repo_root: state.repo_root,
				stage_timer,
				project_names: this.project_names(),
				context: state.context,
				cache_enabled: !state.cache.virtual_project && !state.check_source_filters,
				file_io,
				path_adapter: this._analysis.path_adapter(),
				syntax: new Syntax(this._analysis.typescript_ast_adapters().module_analysis.type_nodes),
				python_class_index: new PythonClassDeclarationsIndex(),
				python_import_index: this._analysis.import_index(),
			},
			scanner: {
				apply_source_filters: state.apply_source_filters,
				ignored_source_registry: this.ignored_source_registry(),
				source_map_cache: map_cache,
				typescript_ast_adapters: this._analysis.typescript_ast_adapters(),
			},
		};
	}
}
