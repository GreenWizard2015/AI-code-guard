import { TypeScriptStatementSloc } from "src/analysis/metrics/type_script_statement_sloc";
import { TYPESCRIPT_CACHE_OWNER, TYPESCRIPT_JSX_SOURCE_KIND } from "src/constants";
import { TypeScriptAstRuntimeDependencies } from "src/core/lint-analysis/type_script_ast_runtime_dependencies";
import type {
	TypeScriptAstContextOptions,
	TypeScriptAstContextRequest,
	TypeScriptAstOptionDependencyGroups,
	TypeScriptAstRuntimeDependenciesContract,
	TypeScriptAstSharedDependencies,
} from "src/core/lint-analysis/types";
import type { SourceFileResolverContract } from "src/core/project-source/types";
import { LintStageTimer } from "src/lint_stage_timer";
import type {
	TypeScriptAstAnalysisServicesOptions,
	TypeScriptAstAliasOptions,
	TypeScriptAstDeclarationOptions,
	TypeScriptAstNodeDispatchOptions,
	TypeScriptAstOptions,
	TypeScriptAstOptionsFactoryContract,
	TypeScriptAstSourceOptions,
} from "src/model/types";
import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptObjectAliasDeclarationIndex } from "src/parser/typescript-aliases/type_script_object_alias_declaration_index";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type {
	TypeScriptSourceFileAdapterProtocol,
	TypeScriptSourceKind,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _per-source AST selection_, _TypeScript analysis option composition_. **/
export class TypeScriptAstContext implements TypeScriptAstOptionsFactoryContract {
	private readonly _options: TypeScriptAstContextOptions;
	private readonly _source_files: TypeScriptSourceFileAdapterProtocol;

	/** Responsibilities: _source-file reuse and parsing_. **/
	private source_file(source_request: TypeScriptAstContextRequest): ts.SourceFile {
		const { file, text } = source_request;
		const existing_source_file = this._options.source_files.get(file);
		const source_matches =
			existing_source_file !== undefined &&
			existing_source_file.fileName === file &&
			existing_source_file.text === text;
		if (source_matches) {
			return existing_source_file;
		}
		return this._source_files.source_file(file, text, true, this.script_kind(file));
	}

	/** Responsibilities: _source resolver selection_. **/
	private source_resolver(source_file: ts.SourceFile): SourceFileResolverContract {
		if (this._options.source_files.get(source_file.fileName) === source_file) {
			return this._options.map_cache.for_map(this._options.source_files);
		}
		const source_map = new Map(this._options.source_files);
		source_map.set(source_file.fileName, source_file);
		return this._options.map_cache.for_map(source_map);
	}

	/** Responsibilities: _script-kind selection_. **/
	private script_kind(file_path: string): TypeScriptSourceKind {
		if (file_path.endsWith(".tsx")) {
			return TYPESCRIPT_JSX_SOURCE_KIND;
		}
		return TYPESCRIPT_CACHE_OWNER;
	}

	/** Responsibilities: _source analysis context_. **/
	private source_context(
		source_request: TypeScriptAstContextRequest,
		stage_timer: LintStageTimerContract,
	): TypeScriptAstSourceOptions {
		const source_file = this.source_file(source_request);
		const source_resolver = this.source_resolver(source_file);
		const traversal = new TypeScriptAstTraversal(source_file, this._options.ast_adapters.typescript);
		traversal.prepare_for_analysis();
		return {
			source_file,
			path_adapter: this._options.path_adapter,
			source_resolver,
			traversal,
			source_io: this._options.source_io,
			project_root: this._options.project_root,
			stage_timer,
		};
	}

	/** Responsibilities: _AST analysis service assembly_. **/
	private analysis_services(
		analysis_groups: TypeScriptAstOptionDependencyGroups,
	): TypeScriptAstAnalysisServicesOptions {
		return {
			statement_sloc: new TypeScriptStatementSloc(this._options.ast_adapters.statements),
			registry_constructor: analysis_groups.observers.registry_constructor,
			syntax: this._options.syntax,
		};
	}

	/** Responsibilities: _AST node dispatch configuration_. **/
	private dispatch_options(
		dispatch_groups: TypeScriptAstOptionDependencyGroups,
	): TypeScriptAstNodeDispatchOptions {
		return {
			node_dispatcher: dispatch_groups.observers.node_dispatcher,
			ownership_node_dispatcher: dispatch_groups.observers.ownership_node_dispatcher,
		};
	}

	/** Responsibilities: _AST declaration analysis configuration_. **/
	private declaration_options(
		declaration_groups: TypeScriptAstOptionDependencyGroups,
	): TypeScriptAstDeclarationOptions {
		return {
			declaration_index: declaration_groups.observers.declaration_index,
			declaration_predicates: declaration_groups.values.declaration_predicates,
			declaration_names: declaration_groups.values.declaration_names,
			instance_bindings: declaration_groups.values.instance_bindings,
		};
	}

	/** Responsibilities: _AST alias analysis configuration_. **/
	private alias_options(alias_groups: TypeScriptAstOptionDependencyGroups): TypeScriptAstAliasOptions {
		return {
			stored_bind_aliases: alias_groups.aliases.stored_bind_aliases,
			static_expression_values: alias_groups.values.static_expression_values,
			expression_names: alias_groups.aliases.expression_names,
			expression_aliases: alias_groups.aliases.expression_aliases,
			require_aliases: alias_groups.aliases.require_aliases,
			call_return_analysis: alias_groups.values.call_return_analysis,
		};
	}

	/** Responsibilities: _per-source AST dependency grouping_. **/
	private ast_options(
		source: TypeScriptAstSourceOptions,
		groups: TypeScriptAstOptionDependencyGroups,
	): TypeScriptAstOptions {
		return {
			source,
			ast_adapters: this._options.ast_adapters,
			traversal_adapter: this._options.traversal_adapter,
			dispatch: this.dispatch_options(groups),
			declarations: this.declaration_options(groups),
			aliases: this.alias_options(groups),
			analysis_services: this.analysis_services(groups),
			reference_settings: {
				stage_name_prefix: "startup.project-context.source-records.record-construction.initialize.call-references",
				resolve_imports: true,
			},
		};
	}

	/** Responsibilities: _AST runtime dependency composition_. **/
	private runtime_dependencies(): TypeScriptAstRuntimeDependenciesContract {
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(this._options.ast_adapters);
		const expression_names = new TypeScriptExpressionNames();
		const shared_dependencies: TypeScriptAstSharedDependencies = {
			declaration_index,
			expression_names,
			expression_aliases: new TypeScriptExpressionAliases(
				"",
				declaration_index,
				expression_names,
				this._options.ast_adapters.expressions,
			),
		};
		return new TypeScriptAstRuntimeDependencies(
			this._options.registry_constructor,
			shared_dependencies,
			this._options.ast_adapters,
		);
	}

	/** Responsibilities: _source context initialization_. **/
	public constructor(options: TypeScriptAstContextOptions) {
		this._options = options;
		this._source_files = options.ast_adapters.compiler.source_files;
	}

	/** Responsibilities: _per-file AST options_. **/
	public options(file: string, text: string): TypeScriptAstOptions {
		return this.timed_options(file, text, new LintStageTimer());
	}

	/** Responsibilities: _timed per-file AST options_. **/
	public timed_options(file: string, text: string, stage_timer: LintStageTimerContract): TypeScriptAstOptions {
		const source_context = this.source_context({ file, text }, stage_timer);
		const runtime_dependencies = this.runtime_dependencies();
		const dependency_groups = {
			observers: runtime_dependencies.observer_dependencies(),
			aliases: runtime_dependencies.alias_dependencies(),
			values: runtime_dependencies.value_dependencies(),
		};
		return this.ast_options(source_context, dependency_groups);
	}
}
