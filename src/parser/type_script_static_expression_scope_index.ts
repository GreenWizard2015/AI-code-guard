import type {
	TypeScriptStaticExpressionBindingNameCache,
	TypeScriptStaticExpressionBindingNameTraversal,
} from "src/model/types";
import type { TypeScriptStaticExpressionScopeIndexContract } from "src/parser/analysis/protocols";
import type { TypeScriptStaticExpressionScopePath } from "src/parser/static_expression_types";
import type { TypeScriptStaticExpressionNodeQuery } from "src/parser/typescript-aliases/protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _lexical scope resolution_, _scope binding index_. **/
export class TypeScriptStaticExpressionScopeIndex implements TypeScriptStaticExpressionScopeIndexContract {
	private readonly _scope_binding_names: TypeScriptStaticExpressionBindingNameCache;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _binding declaration name collection_. **/
	private append_binding_name(names: Set<string>, node: ts.Node): boolean {
		const variable = this._typescript.member_declaration.variable_declaration(node).visit((declaration) => {
				this._typescript.syntax.identifier(declaration.name).visit((name) => { names.add(name.text); return true; }, () => false);
				return true;
			}, () => false);
		if (variable) {
			return true;
		}
		return this._typescript.callable_declaration.parameter(node).visit((parameter) => {
				this._typescript.syntax.identifier(parameter.name).visit((name) => { names.add(name.text); return true; }, () => false);
				return true;
			}, () => false);
	}

	/** Responsibilities: _named scope binding collection_. **/
	private append_scope_bindings(names: Set<string>, node: ts.Node): void {
		const function_declaration = this._typescript.callable_declaration.function_declaration(node).visit((declaration) => {
				if (declaration.name !== undefined) {
					names.add(declaration.name.text);
				}
				return true;
			}, () => false);
		if (function_declaration) {
			return;
		}
		this._typescript.declaration_structure.class_declaration(node).visit((declaration) => {
				if (declaration.name !== undefined) {
					names.add(declaration.name.text);
				}
				return true;
			}, () => false);
	}

	/** Responsibilities: _binding name traversal_. **/
	private append_binding_names(context: TypeScriptStaticExpressionBindingNameTraversal): void {
		const { names, node, root } = context;
		if (this.append_binding_name(names, node)) {
			return;
		}
		this.append_scope_bindings(names, node);
		if (node !== root) {
			if (this._typescript.callable_declaration.function_like(node).visit(() => true, () => false)) {
				return;
			}
		}
		this._typescript.traversal.for_each_child(node, (child) => this.append_binding_names({ names, node: child, root }));
	}

	/** Responsibilities: _enclosing scope lookup_. **/
	private scope_owner(source: TypeScriptStaticExpressionNodeQuery): ts.Node {
		const { node } = source;
		let current = node;
		while (
			this._typescript.syntax.source_file(current).visit(() => false, () => true)
		) {
			if (this._typescript.callable_declaration.function_like(current).visit(() => true, () => false)) {
				return current;
			}
			current = current.parent;
		}
		return current;
	}

	/** Responsibilities: _scope index initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._scope_binding_names = new WeakMap<ts.Node, ReadonlySet<string>>();
		this._typescript = typescript;
	}

	/** Responsibilities: _expression scope path lookup_. **/
	public resolve(source: TypeScriptStaticExpressionNodeQuery): TypeScriptStaticExpressionScopePath {
		const scopes: ts.Node[] = [];
		const owner = this.scope_owner(source);
		let current = owner;
		while (
			this._typescript.syntax.source_file(current).visit(() => false, () => true)
		) {
			if (this._typescript.callable_declaration.function_like(current).visit(() => true, () => false)) {
				scopes.push(current);
			}
			current = current.parent;
		}
		scopes.push(current);
		return { owner, scopes };
	}

	/** Responsibilities: _scope binding-name cache_. **/
	public binding_names(scope: ts.Node): ReadonlySet<string> {
		const cached = this._scope_binding_names.get(scope);
		if (cached !== undefined) {
			return cached;
		}
		const names = new Set<string>();
		this.append_binding_names({ names, node: scope, root: scope });
		this._scope_binding_names.set(scope, names);
		return names;
	}
}
