import { TYPESCRIPT_LANGUAGE } from "src/constants";
import { FileLintRuntime } from "src/core/lint-analysis/file_lint_runtime";
import { FileLinterConfiguration } from "src/core/lint-analysis/file_linter_configuration";
import { TypeScriptAstContext } from "src/core/lint-analysis/type_script_ast_context";
import type { FileLintAnalysisOptionsContract, FileLintRuntimeOptions } from "src/core/lint-analysis/types";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import type { SourceFileMapResolverCacheContract } from "src/core/project-source/types";
import { FileLinter } from "src/linting/file_linting/file_linter";
import { AstPropertyBindingIndex } from "src/model/ast/ast_property_binding_index";
import { Syntax } from "src/parser/analysis/syntax";
import type { ViolationContract } from "src/reporting_protocols";
import type ts from "typescript";

/** Responsibilities: _TypeScript source selection_, _file rule execution_. **/
export class FileLintAnalysis {
	private readonly _options: FileLintAnalysisOptionsContract;

	/** Responsibilities: _file runtime inputs_. **/
	private runtime_options(map_cache: SourceFileMapResolverCacheContract): FileLintRuntimeOptions {
		const state = this._options.state();
		const ast_context = new TypeScriptAstContext({
			project_root: state.repo_root,
			path_adapter: this._options.path_adapter(),
			source_io: state.context.source_io(),
			source_files: this.source_files(),
			map_cache,
			syntax: new Syntax(this._options.typescript_ast_adapters().module_analysis.type_nodes),
			registry_constructor: this._options.registry_constructor(),
			ast_adapters: this._options.typescript_ast_adapters(),
			traversal_adapter: this._options.typescript_ast_adapters().compiler.traversal,
		});
		return {
			analysis: this._options,
			map_cache,
			ast_options: ast_context,
			property_bindings: new AstPropertyBindingIndex(this._options.typescript_ast_adapters()),
		};
	}

	/** Responsibilities: _file analysis initialization_. **/
	public constructor(options: FileLintAnalysisOptionsContract) {
		this._options = options;
	}

	/** Responsibilities: _TypeScript source map_. **/
	public source_files(): Map<string, ts.SourceFile> {
		return new Map(
			this._options
				.source_records()
				.filter((record) => record.language === TYPESCRIPT_LANGUAGE)
				.map((record) => [record.absolute_path, record.typescript_ast.source_file_node()] as const),
		);
	}

	/** Responsibilities: _file rule execution_. **/
	public collect(): ViolationContract[] {
		const map_cache = new SourceFileMapCache();
		const runtime = new FileLintRuntime(this.runtime_options(map_cache));
		const run_options = runtime.options();
		const configuration = new FileLinterConfiguration(this._options);
		const linter = new FileLinter(configuration.options(map_cache));
		return linter.lint_files(run_options);
	}
}
