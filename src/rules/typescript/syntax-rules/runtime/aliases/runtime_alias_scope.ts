import { RuntimeAliasScopeDeclarations } from "src/rules/typescript/syntax-rules/runtime/aliases/runtime_alias_scope_declarations";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { RuntimeAliasScopeContract } from "src/typescript_analysis_protocols";
import type ts from "typescript";

/** Responsibilities: _prototype alias lexical scope_, _declaration shadowing_. **/
export class RuntimeAliasScope implements RuntimeAliasScopeContract {
	private readonly _scope_cache: WeakMap<ts.Node, ts.Node>;
	private readonly _declarations: RuntimeAliasScopeDeclarations;

	/** Responsibilities: _nearest lexical boundary_. **/
	private nearest_boundary(scope_origin: ts.Node): ts.Node {
		let current = scope_origin.parent;
		while (current !== undefined && !this._declarations.boundary(current)) {
			current = current.parent;
		}
		if (current !== undefined) {
			return current;
		}
		return scope_origin.getSourceFile();
	}

	/** Responsibilities: _scope cache initialization_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._scope_cache = new WeakMap<ts.Node, ts.Node>();
		this._declarations = new RuntimeAliasScopeDeclarations(ast_adapters);
	}

	/** Responsibilities: _node lexical scope_. **/
	public lexical_scope(scope_origin: ts.Node): ts.Node {
		const cached_scope = this._scope_cache.get(scope_origin);
		if (cached_scope !== undefined) {
			return cached_scope;
		}
		const resolved_scope = this.nearest_boundary(scope_origin);
		this._scope_cache.set(scope_origin, resolved_scope);
		return resolved_scope;
	}

	/** Responsibilities: _lexical containment_. **/
	public contains(ancestor_scope: ts.Node, descendant: ts.Node): boolean {
		let current = this.lexical_scope(descendant);
		while (current !== ancestor_scope) {
			const parent_scope = this.lexical_scope(current);
			if (parent_scope === current) {
				return false;
			}
			current = parent_scope;
		}
		return true;
	}

	/** Responsibilities: _conditional assignment context_. **/
	public conditional_write(write_candidate: ts.Node, lexical_scope: ts.Node): boolean {
		let current = write_candidate.parent;
		while (current !== undefined) {
			if (current === lexical_scope) {
				break;
			}
			if (this._declarations.conditional_boundary(current)) {
				return true;
			}
			current = current.parent;
		}
		return false;
	}

	/** Responsibilities: _visible prototype alias_. **/
	public visible(alias_declaration: ts.VariableDeclaration, mutation: ts.Node): boolean {
		const declaration_scope = this.lexical_scope(alias_declaration);
		let current = this.lexical_scope(mutation);
		while (current !== declaration_scope) {
			if (this._declarations.scope_declares_name(current, alias_declaration.name.getText())) {
				return false;
			}
			const parent_scope = this.lexical_scope(current);
			if (parent_scope === current) {
				return false;
			}
			if (!this.contains(declaration_scope, parent_scope)) {
				return false;
			}
			current = parent_scope;
		}
		return alias_declaration.pos < mutation.pos && this.contains(declaration_scope, mutation);
	}
}
