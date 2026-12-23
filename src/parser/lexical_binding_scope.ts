import { LexicalDeclarationScope } from "src/parser/lexical_declaration_scope";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstTraversalAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	LexicalBindingScopeContract,
	LexicalScopedNameQuery,
	LexicalShadowedNameQuery,
} from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _lexical declaration lookup_, _scope ownership_. **/
export class LexicalBindingScope implements LexicalBindingScopeContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _declarations: LexicalDeclarationScope;
	private readonly _callable_declarations: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;

	/** Responsibilities: _lexical scope boundary classification_. **/
	private scope_boundary(scope_node: ts.Node): boolean {
		switch (scope_node.kind) {
			case ts.SyntaxKind.SourceFile:
			case ts.SyntaxKind.Block:
			case ts.SyntaxKind.ModuleBlock:
			case ts.SyntaxKind.CatchClause:
				return true;
			default:
				return this._callable_declarations.is_function_like(scope_node);
		}
	}

	/** Responsibilities: _nearest lexical scope_. **/
	private nearest_scope(start_node: ts.Node, move_outward = false): ts.Node {
		let current = start_node;
		if (move_outward) {
			const parent = current.parent;
			if (parent === undefined) {
				return current;
			}
			current = parent;
		}
		while (!this.scope_boundary(current)) {
			const parent = current.parent;
			if (parent === undefined) {
				return this._source_file;
			}
			current = parent;
		}
		return current;
	}

	/** Responsibilities: _scope declaration lookup_. **/
	private scope_declares_name(query: LexicalScopedNameQuery): boolean {
		if (this._declarations.parameters_match(query.scope, query.name, query.type_name)) {
			return true;
		}
		let found = false;
		this._traversal.for_each_child(query.scope, (child) => {
			if (!found) {
				found = this.declaration_in_scope(child, query);
			}
		});
		return found;
	}

	/** Responsibilities: _scope subtree declaration lookup_. **/
	private declaration_in_scope(declaration_node: ts.Node, query: LexicalScopedNameQuery): boolean {
		if (declaration_node !== query.scope && this.scope_boundary(declaration_node)) {
			return false;
		}
		const name_query: LexicalShadowedNameQuery = {
			node: declaration_node,
			name: query.name,
			type_name: query.type_name,
		};
		if (this._declarations.declaration_name(name_query)) {
			return true;
		}
		let found = false;
		this._traversal.for_each_child(declaration_node, (child) => {
			if (!found) {
				found = this.declaration_in_scope(child, query);
			}
		});
		return found;
	}

	/** Responsibilities: _lexically shadowed declaration lookup_. **/
	private shadowed_name(query: LexicalShadowedNameQuery): boolean {
		let scope = this.nearest_scope(query.node);
		while (true) {
			if (this.scope_declares_name({ scope, name: query.name, type_name: query.type_name })) {
				return true;
			}
			const next_scope = this.nearest_scope(scope, true);
			if (next_scope === scope) {
				return false;
			}
			scope = next_scope;
		}
	}

	/** Responsibilities: _lexical scope analysis setup_. **/
	public constructor(source_file: ts.SourceFile, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._source_file = source_file;
		this._declarations = new LexicalDeclarationScope(source_file, ast_adapters);
		this._callable_declarations = ast_adapters.declarations.callables;
		this._traversal = ast_adapters.compiler.traversal;
	}

	/** Responsibilities: _type name shadowing_. **/
	public type_name_shadowed(type_reference: ts.Node, name: string): boolean {
		return this.shadowed_name({ node: type_reference, name, type_name: true });
	}

	/** Responsibilities: _value name shadowing_. **/
	public value_name_shadowed(value_reference: ts.Node, name: string): boolean {
		return this.shadowed_name({ node: value_reference, name, type_name: false });
	}
}
