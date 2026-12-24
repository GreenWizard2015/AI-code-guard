import { TypeScriptRuleScope } from "src/core/lint-analysis/type_script_rule_scope";
import { FileLintWorkerModeKind } from "src/core/lint-analysis/types";
import type { FileLintRunOptions, FileLintRuntimeOptions, FileLintWorkerMode } from "src/core/lint-analysis/types";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { DuplicateTypeShapes } from "src/duplicate_type_shapes";
import { DEFAULT_CODING_RULE_LINTER_OPTIONS } from "src/linting/constants";
import { CodingRuleLinter } from "src/linting/file_linting/coding_rule_linter";
import { FileViolationCollector } from "src/linting/file_linting/file_violation_collector";
import { ProjectTestTargetImportPaths } from "src/linting/test-target-imports/project_test_target_import_paths";
import { TestFileViolationCollector } from "src/linting/test_file_violation_collector";
import type { CodingRuleLinterOptions } from "src/linting/types";
import type { PythonProjectNames } from "src/model_types";
import { Syntax } from "src/parser/analysis/syntax";
import type { ProjectSourceAnalysisOptionsContract } from "src/project_analysis_types";
import { CodeCategoryIndex } from "src/rules/support/code_category_index";
import type { CodeCategoryIndexContract } from "src/rules/support/protocols";
import type { CodingRuleLinterContract, FileViolationCollectorContract } from "src/shared_services_protocols";
import type { TestFileViolationCollectorContract } from "src/testing_protocols";

/** Responsibilities: _file runtime configuration_, _Python worker names_. **/
export class FileLintRuntime {
	private readonly _options: FileLintRuntimeOptions;
	private readonly _project_scope: ProjectSourceAnalysisOptionsContract;
	private readonly _source_relative_paths: ReadonlyMap<string, string>;

	/** Responsibilities: _ignore-file content_. **/
	private ignore_file_content(): string[] {
		const json_adapter = new NodeRuntimeAdapter();
		const state = this._options.analysis.state();
		const source_io = state.context.source_io();
		const content: string[] = [];
		for (const path of state.ignore_files) {
			let identity = json_adapter.encode([path, false, ""]);
			if (source_io.source_available(path)) {
				identity = json_adapter.encode([path, true, source_io.source_text(path)]);
			}
			content.push(identity);
		}
		content.sort();
		return content;
	}

	/** Responsibilities: _file analysis identity inputs_. **/
	private identity_content(context_identity: string): string {
		const json_adapter = new NodeRuntimeAdapter();
		const state = this._options.analysis.state();
		const entry_files = [...state.inventory.entry_files];
		entry_files.sort();
		const ignore_content = this.ignore_file_content();
		return json_adapter.encode([context_identity, entry_files, ignore_content]);
	}

	/** Responsibilities: _test violation collection_. **/
	private test_violation_collector(source_paths: string[]): TestFileViolationCollectorContract {
		const state = this._options.analysis.state();
		const import_paths = new ProjectTestTargetImportPaths({
			root: state.repo_root,
			context: state.context,
			map_cache: this._options.map_cache,
			import_index: this._options.analysis.import_index(),
			path_adapter: this._options.analysis.path_adapter(),
			ast_adapters: this._options.analysis.typescript_ast_adapters(),
		});
		return new TestFileViolationCollector({
			import_resolver: import_paths,
			source_paths,
			project_root: state.repo_root,
			source_io: state.context.source_io(),
			path_adapter: this._options.analysis.path_adapter(),
			ast_adapters: {
				declarations: this._options.analysis.typescript_ast_adapters().declarations,
				expressions: this._options.analysis.typescript_ast_adapters().expressions,
				module_bindings: this._options.analysis.typescript_ast_adapters().module_analysis.module_bindings,
				traversal: this._options.analysis.typescript_ast_adapters().compiler.traversal,
				source_files: this._options.analysis.typescript_ast_adapters().compiler.source_files,
			},
		});
	}

	/** Responsibilities: _relative entry points_. **/
	private entry_point_files(): ReadonlySet<string> {
		const entry_paths = this._project_scope.scanner().entry_point_files();
		const relative_entry_paths: string[] = [];
		for (const entry_path of entry_paths) {
			const relative_path = this._source_relative_paths.get(entry_path);
			if (relative_path === undefined) {
				throw new Error(`Project entry point has no source record: ${entry_path}`);
			}
			relative_entry_paths.push(relative_path);
		}
		return new Set(relative_entry_paths);
	}

	/** Responsibilities: _source code categories_. **/
	private code_categories(): CodeCategoryIndexContract {
		const code_categories = new CodeCategoryIndex(this._options.analysis.path_adapter());
		code_categories.index_sources(this._options.analysis.source_records());
		return code_categories;
	}

	/** Responsibilities: _test-aware violation collection_. **/
	private violation_collector(): FileViolationCollectorContract {
		const file_io = this._options.analysis.file_io();
		const source_io = this._options.analysis.source_io();
		return new FileViolationCollector({
			tests: this.test_violation_collector(
				Array.from(this._options.analysis.source_records(), (record) => record.relative_path),
			),
			file_io,
			source_io,
			entry_point_files: this.entry_point_files(),
			code_categories: this.code_categories(),
			path_adapter: this._options.analysis.path_adapter(),
			source_files: this._options.analysis.typescript_ast_adapters().compiler.source_files,
			typescript_ast_adapters: this._options.analysis.typescript_ast_adapters(),
		});
	}

	/** Responsibilities: _coding rule execution configuration_. **/
	private coding_rule_linter(): CodingRuleLinterContract {
		const state = this._options.analysis.state();
		const filesystem_fallback = !state.cache.virtual_project;
		const apply_source_filters = state.apply_source_filters;
		const options: CodingRuleLinterOptions = {
			...DEFAULT_CODING_RULE_LINTER_OPTIONS,
			filesystem_fallback,
			apply_source_filters,
			registry_constructor: this._options.analysis.registry_constructor(),
			path_adapter: this._options.analysis.path_adapter(),
			typescript_ast_adapters: this._options.analysis.typescript_ast_adapters(),
		};
		return new CodingRuleLinter({
			rule_scope: new TypeScriptRuleScope(state.project_scope),
			project_root: state.repo_root,
			source_io: state.context.source_io(),
			project_names: state.names,
			map_cache: this._options.map_cache,
			ast_options_factory: this._options.ast_options,
			syntax: new Syntax(this._options.analysis.typescript_ast_adapters().module_analysis.type_nodes),
			duplicate_type_shapes: new DuplicateTypeShapes(this._options.analysis.typescript_ast_adapters().typescript),
			property_bindings: this._options.property_bindings,
			options,
		});
	}

	/** Responsibilities: _file worker mode_. **/
	private worker_mode(): FileLintWorkerMode {
		const state = this._options.analysis.state();
		return {
			kind: FileLintWorkerModeKind.Project,
			metadata: {
				project_files: state.inventory.project_files,
				entry_files: state.inventory.entry_files,
				ignored_directories: state.inventory.ignored_directories,
				directory_files: state.inventory.files,
				virtual_project: state.cache.virtual_project,
			},
			scope: state.project_scope,
		};
	}

	/** Responsibilities: _runtime initialization_. **/
	public constructor(options: FileLintRuntimeOptions) {
		this._options = options;
		this._project_scope = options.analysis.state().project_scope;
		this._source_relative_paths = options.analysis.source_relative_paths();
	}

	/** Responsibilities: _Python worker names_. **/
	public python_project_names(): PythonProjectNames {
		const names = this._options.analysis.names();
		return {
			project_class_names: names.python_class_names,
			project_protocol_names: names.project_protocol_names,
			project_type_names: names.project_type_names,
			project_alias_names: names.project_alias_names,
		};
	}

	/** Responsibilities: _file runtime configuration_. **/
	public options(): FileLintRunOptions {
		const state = this._options.analysis.state();
		const stage_timer = this._options.analysis.stage_timer();
		const analysis_identity = this._options.analysis.analysis_identity();
		const context_identity = analysis_identity.content(this.identity_content(analysis_identity.analyzer()));
		return {
			source: {
				files: state.inventory.files,
				repo_root: state.repo_root,
				names: this.python_project_names(),
				context: state.context,
				ignored_files: state.inventory.ignored_files,
				analysis_identity,
				context_identity,
				cache_miss_usage: state.cache.cache_miss_usage,
			},
			services: {
				timers: [stage_timer],
				coding_rule_linter: this.coding_rule_linter(),
				violation_collector: this.violation_collector(),
				clean_cache_records: true,
			},
			worker_mode: this.worker_mode(),
		};
	}
}
