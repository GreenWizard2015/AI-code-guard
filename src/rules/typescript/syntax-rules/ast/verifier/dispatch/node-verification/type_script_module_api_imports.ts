import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAmbientApiBindingsAdapterProtocol } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/type_script_ambient_api_binding_protocols";
import type { ModuleApiImportsState } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/type_script_ambient_api_binding_protocols";
import { TypeScriptModuleApiAliasPropagation } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/type_script_module_api_alias_propagation";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionLiteralAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _module import collection_, _local import alias propagation_, _source binding classification_. **/
export class TypeScriptModuleApiImports {
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _state: ModuleApiImportsState;
	private readonly _source_file: ts.SourceFile;
	private readonly _alias_propagation: TypeScriptModuleApiAliasPropagation;
	private readonly _ambient_api_bindings: TypeScriptAmbientApiBindingsAdapterProtocol;

	/** Responsibilities: _imported function classification_. **/
	private imported_function(element: ts.ImportSpecifier, imported_name: string): boolean {
		if (element.isTypeOnly || !/^[a-z_$]/.test(element.name.text)) {
			return false;
		}
		return !/^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/.test(imported_name);
	}

	/** Responsibilities: _named import binding_. **/
	private collect_named_binding(element: ts.ImportSpecifier): void {
		let imported_name = element.name.text;
		if (element.propertyName !== undefined) {
			imported_name = element.propertyName.text;
		}
		if (!this.imported_function(element, imported_name)) {
			return;
		}
		this._state.functions.add(element.name.text);
		this._state.direct_imports.set(element.name.text, this.import_module_name(element));
	}

	/** Responsibilities: _binding module lookup_. **/
	private import_module_name(binding: ts.Node): string {
		let current = binding;
		while (current.parent !== undefined) {
			current = current.parent;
			if (!this._module_bindings.is_import_declaration(current)) {
				continue;
			}
			if (this._literals.is_string_literal(current.moduleSpecifier)) {
				return current.moduleSpecifier.text;
			}
			return "";
		}
		return "";
	}

	/** Responsibilities: _default import collection_. **/
	private collect_default_import(clause: ts.ImportClause): void {
		if (clause.name === undefined) {
			return;
		}
		this._state.namespaces.add(clause.name.text);
		this._state.functions.add(clause.name.text);
		this._state.direct_imports.set(clause.name.text, this.import_module_name(clause));
	}

	/** Responsibilities: _external runtime import clause_. **/
	private runtime_import_clauses(statement: ts.Statement): readonly ts.ImportClause[] {
		if (!this._module_bindings.is_import_declaration(statement)) {
			return [];
		}
		if (!this._literals.is_string_literal(statement.moduleSpecifier)) {
			return [];
		}
		const module_name = statement.moduleSpecifier.text;
		if (module_name.startsWith(".") || module_name.startsWith("src/")) {
			return [];
		}
		const clause = statement.importClause;
		if (clause === undefined || clause.isTypeOnly) {
			return [];
		}
		return [clause];
	}

	/** Responsibilities: _named import collection_. **/
	private collect_named_imports(clause: ts.ImportClause): void {
		const bindings = clause.namedBindings;
		if (bindings === undefined) {
			return;
		}
		if (this._module_bindings.is_namespace_import(bindings)) {
			this._state.namespaces.add(bindings.name.text);
			this._state.direct_imports.set(bindings.name.text, this.import_module_name(bindings));
			return;
		}
		if (!this._module_bindings.is_named_imports(bindings)) {
			return;
		}
		for (const element of bindings.elements) {
			this.collect_named_binding(element);
		}
	}

	/** Responsibilities: _external module import collection_. **/
	private collect_import(statement: ts.Statement): void {
		for (const clause of this.runtime_import_clauses(statement)) {
			this.collect_default_import(clause);
			this.collect_named_imports(clause);
		}
	}

	/** Responsibilities: _module import builder dependencies_. **/
	public constructor(
		adapters: TypeScriptAstAdapterDependencies,
		source_file: ts.SourceFile,
		ambient_api_bindings: TypeScriptAmbientApiBindingsAdapterProtocol,
	) {
		this._module_bindings = adapters.module_analysis.module_bindings;
		this._literals = adapters.expressions.literals;
		this._source_file = source_file;
		this._ambient_api_bindings = ambient_api_bindings;
		this._state = {
			namespaces: new Set(),
			functions: new Set(),
			direct_imports: new Map(),
			module_names: new Map(),
		};
		this._alias_propagation = new TypeScriptModuleApiAliasPropagation(adapters, source_file, this._state);
	}

	/** Responsibilities: _module import collection_. **/
	public collect_imports(): void {
		for (const statement of this._source_file.statements) {
			this.collect_import(statement);
		}
	}

	/** Responsibilities: _local import alias closure_. **/
	public resolve_aliases(): ModuleApiImportsState {
		for (const [binding, module_name] of this._state.direct_imports) {
			this._state.module_names.set(binding, module_name);
		}
		this._ambient_api_bindings.append_to(this._source_file, this._state);
		this._alias_propagation.propagate();
		return this._state;
	}
}
