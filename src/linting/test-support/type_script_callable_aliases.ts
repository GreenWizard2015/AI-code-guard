import type { NodeReadonlyStringSetCache } from "src/cache_types";
import { TypeScriptCallableAliasCollector } from "src/linting/test-support/type_script_callable_alias_collector";
import type {
	TypeScriptCallableAliasesContract,
	TypeScriptExpressionAliasesContract,
} from "src/typescript_runtime_protocols";
import type {
	TypeScriptCallableAliasAstAdapters as CallableAliasAdapters,
	TypeScriptCallableDeclarationAdapters,
} from "src/linting/test-support/types";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _callable alias collection_, _lexical alias lookup_. **/
export class TypeScriptCallableAliases implements TypeScriptCallableAliasesContract {
	private readonly _expression_aliases: TypeScriptExpressionAliasesContract;
	private readonly _scope_alias_cache: NodeReadonlyStringSetCache;
	private readonly _declarations: TypeScriptCallableDeclarationAdapters;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _ast_adapters: CallableAliasAdapters;

	/** Responsibilities: _scope alias cache_. **/
	private cached_scope_names(scope: ts.Node): ReadonlySet<string> {
		const cached = this._scope_alias_cache.get(scope);
		if (cached !== undefined) {
			return cached;
		}
		const collector = new TypeScriptCallableAliasCollector(scope, this._expression_aliases, this._ast_adapters);
		collector.collect();
		const names = collector.names();
		this._scope_alias_cache.set(scope, names);
		return names;
	}

	/** Responsibilities: _scope ancestry collection_. **/
	private scope_nodes(node: ts.Node): ts.Node[] {
		const scopes: ts.Node[] = [];
		let current = node;
		while (!this._declarations.named.is_source_file(current)) {
			if (this._declarations.callables.is_function_like(current)) {
				scopes.push(current);
			}
			current = current.parent;
		}
		scopes.push(current);
		return scopes;
	}

	/** Responsibilities: _field initialization_. **/
	public constructor(
		expression_aliases: TypeScriptExpressionAliasesContract,
		ast_adapters: CallableAliasAdapters,
	) {
		this._expression_aliases = expression_aliases;
		this._declarations = ast_adapters.declarations;
		this._expression_shape = ast_adapters.expressions.shape;
		this._ast_adapters = ast_adapters;
		this._scope_alias_cache = new WeakMap();
	}

	/** Responsibilities: _callable alias names_. **/
	public names(node: ts.Node): ReadonlySet<string> {
		const scopes = this.scope_nodes(node);
		const first_scope = scopes[0];
		if (first_scope !== undefined && scopes.length === 1) {
			return this.cached_scope_names(first_scope);
		}
		const names = new Set<string>();
		for (const scope of scopes) {
			for (const name of this.cached_scope_names(scope)) {
				names.add(name);
			}
		}
		return names;
	}

	/** Responsibilities: _callable alias classification_. **/
	public contains(expression: ts.Expression, usage: ts.Node): boolean {
		const current = this._expression_aliases.unwrapped(expression);
		if (!this._expression_shape.is_identifier(current)) {
			return false;
		}
		return this.names(usage).has(current.text);
	}
}
