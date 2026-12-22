import { TYPESCRIPT_LANGUAGE } from "src/constants";
import type { SourceFileMapResolverCacheContract } from "src/core/project-source/types";
import { TypeScriptModuleExportsContext } from "src/focused/module-resolution/exports/type_script_module_exports_context";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ProjectSourceAnalysisOptionsContract } from "src/project_analysis_types";
import { InheritedStateProjectGraph } from "src/rules/typescript/syntax-rules/ast/verifier/inherited-state/inherited_state_project_graph";
import { TypeScriptInheritedStateSymbolIndex } from "src/rules/typescript/syntax-rules/ast/verifier/inherited-state/type_script_inherited_state_symbol_index";
import type { LintProjectContextContract } from "src/shared_services_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import type {
	InheritedStateCache,
	InheritedStateDeclaration,
	InheritedStateNodes,
	TypeScriptInheritedStateClassNamesContract,
} from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _project declaration indexing_, _inherited state caching_. **/
export class TypeScriptInheritedStateClassNames implements TypeScriptInheritedStateClassNamesContract {
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _scope_cache: InheritedStateCache;
	private readonly _collection_mutators: ReadonlySet<string>;
	private readonly _source_map_cache: SourceFileMapResolverCacheContract;

	/** Responsibilities: _source declaration indexing_. **/
	/** Responsibilities: _module export resolution_. **/
	private module_exports(
		root: string,
		context: LintProjectContextContract,
		path_adapter: NodePathAdapterProtocol,
	): TypeScriptModuleExportsContract {
		const source_files = new Map<string, ts.SourceFile>();
		for (const record of context.files()) {
			if (record.language === TYPESCRIPT_LANGUAGE) {
				source_files.set(record.absolute_path, record.typescript_ast.source_file_node());
			}
		}
		const exports_context = new TypeScriptModuleExportsContext({
			project_root: root,
			source_files: this._source_map_cache.for_map(source_files),
			filesystem_fallback: false,
			source_io: context.source_io(),
			path_adapter,
			typescript: this._ast_adapters.typescript,
		});
		return exports_context.module_exports();
	}

	/** Responsibilities: _project state collector initialization_. **/
	public constructor(
		collection_mutators: ReadonlySet<string>,
		source_map_cache: SourceFileMapResolverCacheContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._scope_cache = new WeakMap();
		this._collection_mutators = collection_mutators;
		this._source_map_cache = source_map_cache;
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _project declaration records_. **/
	public declarations(scope: ProjectSourceAnalysisOptionsContract): InheritedStateDeclaration[] {
		const module_exports = this.module_exports(scope.root(), scope.context(), scope.path_adapter());
		const symbol_index = new TypeScriptInheritedStateSymbolIndex(
			module_exports,
			this._ast_adapters.module_analysis.module_bindings,
			this._ast_adapters.expressions.literals,
		);
		return scope
			.context()
			.files()
			.flatMap((record) => {
				if (record.language !== TYPESCRIPT_LANGUAGE) {
					return [];
				}
				const source_file = record.typescript_ast.source_file_node();
				const source_module = symbol_index.source_module(source_file);
				const syntax_nodes = record.traversal.declaration_lists().class_interface_nodes;
				return symbol_index.declarations_for_file(record.normalized_ast.source.classes, syntax_nodes, source_module);
			});
	}

	/** Responsibilities: _cached inherited state collection_. **/
	public collect(scope: ProjectSourceAnalysisOptionsContract): InheritedStateNodes {
		const cached_names = this._scope_cache.get(scope);
		if (cached_names !== undefined) {
			return cached_names;
		}
		const declarations = this.declarations(scope);
		const graph = new InheritedStateProjectGraph(declarations, this._collection_mutators, this._ast_adapters);
		const stateful_names = graph.direct_stateful_names();
		graph.inherited_state_nodes(stateful_names);
		this._scope_cache.set(scope, stateful_names);
		return stateful_names;
	}
}
