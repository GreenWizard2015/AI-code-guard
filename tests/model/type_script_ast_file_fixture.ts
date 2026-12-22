import { resolve } from "node:path";
import type { ProjectContextAdapters } from "src/core/context/types";
import { TypeScriptAstContext } from "src/core/lint-analysis/type_script_ast_context";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { LintStageTimer } from "src/lint_stage_timer";
import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import { TypeScriptAstNodeObserverRegistry } from "src/model/type_script_ast_node_observer_registry";
import type { TypeScriptAstOptions, TypeScriptAstOptionsFactoryContract } from "src/model/types";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import { Syntax } from "src/parser/analysis/syntax";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptSourceFileAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { ProjectContextAdapterAssemblyAdapterProtocol } from "tests/core/types";

/** Responsibilities: _standalone AST file creation_, _analysis option composition_. **/
export class TypeScriptAstFileFixture implements TypeScriptAstOptionsFactoryContract {
	private readonly _source_file_adapter: TypeScriptSourceFileAdapterProtocol;
	private readonly _project_context_adapters: ProjectContextAdapters;
	private readonly _typescript_ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _default analysis timer creation_. **/
	private default_stage_timer(): LintStageTimerContract {
		return new LintStageTimer();
	}

	/** Responsibilities: _AST file fixture dependencies_. **/
	public constructor(project_context_adapter_assembly: ProjectContextAdapterAssemblyAdapterProtocol) {
		this._project_context_adapters = project_context_adapter_assembly.adapters();
		this._typescript_ast_adapters = this._project_context_adapters.typescript_ast_adapters;
		this._source_file_adapter = this._typescript_ast_adapters.compiler.source_files;
	}

	/** Responsibilities: _AST registry fixture setup_. **/
	public registry_factory(): TypeScriptAstNodeObserverRegistryConstructorContract {
		return TypeScriptAstNodeObserverRegistry;
	}

	/** Responsibilities: _TypeScript module adapters_. **/
	public module_dependencies(): TypeScriptAstAdapterDependencies["typescript"] {
		return this._typescript_ast_adapters.typescript;
	}

	/** Responsibilities: _standalone AST file creation_. **/
	public create(file: string, text: string): TypeScriptAstFile {
		return new TypeScriptAstFile(file, text, this.options(file, text));
	}

	/** Responsibilities: _default standalone AST options_. **/
	public options(file: string, text: string): TypeScriptAstOptions {
		return this.timed_options(file, text, this.default_stage_timer());
	}

	/** Responsibilities: _timed standalone AST options_. **/
	public timed_options(file: string, text: string, stage_timer: LintStageTimerContract): TypeScriptAstOptions {
		const source_file = this._source_file_adapter.source_file(
			file,
			text,
			true,
			file.endsWith(".tsx") ? "typescript-jsx" : "typescript",
		);
		const source_files = new Map([[file, source_file]]);
		const source_io = new InMemoryProjectSourceIO(
			new Map([[resolve(file), text]]),
			this._project_context_adapters.node_path_adapter,
		);
		const resolver_cache = new SourceFileMapCache();
		const context = new TypeScriptAstContext({
			project_root: resolve("."),
			path_adapter: this._project_context_adapters.node_path_adapter,
			source_io,
			source_files,
			map_cache: resolver_cache,
			syntax: new Syntax(this._typescript_ast_adapters.module_analysis.type_nodes),
			registry_constructor: this.registry_factory(),
			ast_adapters: this._typescript_ast_adapters,
			traversal_adapter: this._typescript_ast_adapters.compiler.traversal,
		});
		return context.timed_options(file, text, stage_timer);
	}
}
