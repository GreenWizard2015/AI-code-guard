import type { NodeReadonlyStringSetCache } from "src/cache_types";
import { TypeScriptObjectCallableScopeAnalysis } from "src/linting/test-support/type_script_object_callable_scope_analysis";
import type { TypeScriptObjectCallableScopeAstAdapters } from "src/linting/test-support/types";
import type { TypeScriptAstDeclarationAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptCallableTypePropertiesContract,
	TypeScriptExpressionAliasesContract,
	TypeScriptObjectCallableAliasesContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _object callable alias collection_, _scoped callable lookup_. **/
export class TypeScriptObjectCallableAliases implements TypeScriptObjectCallableAliasesContract {
	private readonly _property_names: TypeScriptCallableTypePropertiesContract;
	private readonly _expression_aliases: TypeScriptExpressionAliasesContract;
	private readonly _scope_alias_cache: NodeReadonlyStringSetCache;
	private readonly _declarations: TypeScriptAstDeclarationAdapterDependencies;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _ast_adapters: TypeScriptObjectCallableScopeAstAdapters;

	/** Responsibilities: _scope analysis_. **/
	private collect(scope: ts.Node): ReadonlySet<string> {
		const analysis = new TypeScriptObjectCallableScopeAnalysis({
			root: scope,
			property_names: this._property_names,
			expression_aliases: this._expression_aliases,
			ast_adapters: this._ast_adapters,
		});
		let changed = analysis.append();
		while (changed) {
			changed = analysis.append();
		}
		return analysis.names();
	}

	/** Responsibilities: _typed object scope traversal_. **/
	private scopes(scope_node: ts.Node): ts.Node[] {
		const scopes: ts.Node[] = [];
		let current = scope_node;
		while (!this._declarations.named.is_source_file(current)) {
			if (this._declarations.callables.is_function_like(current)) {
				scopes.push(current);
			}
			current = current.parent;
		}
		scopes.push(current);
		return scopes;
	}

	/** Responsibilities: _typed object alias cache_. **/
	private cached_scope_names(scope: ts.Node): ReadonlySet<string> {
		const cached = this._scope_alias_cache.get(scope);
		if (cached !== undefined) {
			return cached;
		}
		const names = this.collect(scope);
		this._scope_alias_cache.set(scope, names);
		return names;
	}

	/** Responsibilities: _typed callable alias membership_. **/
	private contains_name(name: string, scopes: readonly ts.Node[]): boolean {
		for (const scope of scopes) {
			if (this.cached_scope_names(scope).has(name)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _typed object composition_. **/
	public constructor(
		property_names: TypeScriptCallableTypePropertiesContract,
		expression_aliases: TypeScriptExpressionAliasesContract,
		ast_adapters: TypeScriptObjectCallableScopeAstAdapters,
	) {
		this._property_names = property_names;
		this._expression_aliases = expression_aliases;
		this._declarations = ast_adapters.declarations;
		this._expression_shape = ast_adapters.expressions.shape;
		this._ast_adapters = ast_adapters;
		this._scope_alias_cache = new WeakMap();
	}

	/** Responsibilities: _typed object alias collection_. **/
	public names(node: ts.Node): ReadonlySet<string> {
		const scopes = this.scopes(node);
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

	/** Responsibilities: _typed object alias classification_. **/
	public contains(expression: ts.Expression, node: ts.Node): boolean {
		const current = this._expression_aliases.unwrapped(expression);
		if (!this._expression_shape.is_identifier(current)) {
			return false;
		}
		return this.contains_name(current.text, this.scopes(node));
	}
}
