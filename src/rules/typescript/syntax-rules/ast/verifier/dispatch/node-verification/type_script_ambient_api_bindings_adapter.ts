import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type {
	ModuleApiImportsState,
	TypeScriptAmbientApiBindingsAdapterProtocol,
} from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/type_script_ambient_api_binding_protocols";
import type {
	AmbientApiBindings,
	AmbientApiBindingsBySource,
	AmbientApiCandidateNames,
} from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleAnalysisAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _ambient API module binding_, _import state population_. **/
export class TypeScriptAmbientApiBindingsAdapter implements TypeScriptAmbientApiBindingsAdapterProtocol {
	private readonly _bindings_by_source: AmbientApiBindingsBySource;
	private readonly _expressions: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _module_analysis: TypeScriptModuleAnalysisAdapterProtocol;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;
	private readonly _standard_library_names: ReadonlySet<string>;

	/** Responsibilities: _imported identifier names_. **/
	private append_import_bindings(bindings: ts.NamedImportBindings, names: Set<string>): void {
		if (this._module_bindings.is_namespace_import(bindings)) {
			names.add(bindings.name.text);
			return;
		}
		if (this._module_bindings.is_named_imports(bindings)) {
			for (const element of bindings.elements) {
				names.add(element.name.text);
			}
		}
	}

	/** Responsibilities: _import declaration binding names_. **/
	private append_import_names(statement: ts.Statement, names: Set<string>): void {
		if (!this._module_bindings.is_import_declaration(statement) || statement.importClause === undefined) {
			return;
		}
		const clause = statement.importClause;
		if (clause.name !== undefined) {
			names.add(clause.name.text);
		}
		if (clause.namedBindings !== undefined) {
			this.append_import_bindings(clause.namedBindings, names);
		}
	}

	/** Responsibilities: _imported identifier names_. **/
	private imported_names(import_source: ts.SourceFile): ReadonlySet<string> {
		const names = new Set<string>();
		for (const statement of import_source.statements) {
			this.append_import_names(statement, names);
		}
		return names;
	}

	/** Responsibilities: _ambient API candidate names_. **/
	private candidate_names(binding_source: ts.SourceFile): AmbientApiCandidateNames {
		const candidates = new Set<string>();
		const declarations = new Set<string>();
		const visit = (node: ts.Node): void => {
			if (this._expressions.is_identifier(node)) {
				if (this._module_analysis.declaration_binding_name(node)) {
					declarations.add(node.text);
				}
				if (!this._module_analysis.named_node_name(node) && !this._standard_library_names.has(node.text)) {
					candidates.add(node.text);
				}
			}
			this._traversal.for_each_child(node, visit);
		};
		visit(binding_source);
		return { candidates, declarations };
	}

	/** Responsibilities: _ambient API candidate filtering_. **/
	private filter_candidate_names(
		candidates: Set<string>,
		declarations: ReadonlySet<string>,
		imported_names: ReadonlySet<string>,
	): void {
		for (const name of imported_names) {
			candidates.delete(name);
		}
		for (const name of declarations) {
			candidates.delete(name);
		}
	}

	/** Responsibilities: _ambient API binding map_. **/
	private binding_map(candidates: ReadonlySet<string>): AmbientApiBindings {
		const bindings: Map<string, string> = new Map();
		for (const name of candidates) {
			bindings.set(name, `globalThis.${name}`);
		}
		return bindings;
	}

	/** Responsibilities: _ambient API candidate discovery_. **/
	private collect_bindings(binding_source: ts.SourceFile): AmbientApiBindings {
		const { candidates, declarations } = this.candidate_names(binding_source);
		this.filter_candidate_names(candidates, declarations, this.imported_names(binding_source));
		return this.binding_map(candidates);
	}

	/** Responsibilities: _ambient API binding dependencies_. **/
	public constructor(adapters: TypeScriptAstAdapterDependencies) {
		this._bindings_by_source = new WeakMap();
		this._expressions = adapters.expressions.shape;
		this._module_analysis = adapters.typescript.module_analysis;
		this._module_bindings = adapters.module_analysis.module_bindings;
		this._traversal = adapters.compiler.traversal;
		this._standard_library_names = adapters.standard_type_names;
	}

	/** Responsibilities: _source ambient API bindings_. **/
	public bindings(cached_source: ts.SourceFile): AmbientApiBindings {
		let bindings = this._bindings_by_source.get(cached_source);
		if (bindings === undefined) {
			bindings = this.collect_bindings(cached_source);
			this._bindings_by_source.set(cached_source, bindings);
		}
		return bindings;
	}

	/** Responsibilities: _ambient API import-state bindings_. **/
	public append_to(import_state_source: ts.SourceFile, state: ModuleApiImportsState): void {
		for (const [name, module_name] of this.bindings(import_state_source)) {
			if (state.direct_imports.has(name)) {
				continue;
			}
			state.namespaces.add(name);
			state.functions.add(name);
			state.direct_imports.set(name, module_name);
			state.module_names.set(name, module_name);
		}
	}
}
