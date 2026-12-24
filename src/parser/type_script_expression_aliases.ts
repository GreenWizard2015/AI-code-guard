import type { NodeReadonlyStringSetCache } from "src/cache_types";
import type { TypeScriptExpressionAliasCollectorContract } from "src/parser/typescript-aliases/protocols";
import { TypeScriptExpressionAliasCollector } from "src/parser/typescript-aliases/type_script_expression_alias_collector";
import { TypeScriptExpressionTarget } from "src/parser/typescript-aliases/type_script_expression_target";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptModuleCallableDeclarationAdapterProtocol,
	TypeScriptModuleSyntaxAdapterProtocol,
} from "src/type_script_module_match_adapter_protocols";
import type {
	TypeScriptExpressionAliasesContract,
	TypeScriptExpressionQuery,
	TypeScriptExpressionReceiverQuery,
	TypeScriptObjectAliasDeclarationIndexContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _expression alias resolution_, _target identity matching_, _scope alias cache ownership_. **/
export class TypeScriptExpressionAliases implements TypeScriptExpressionAliasesContract {
	private readonly _target: TypeScriptExpressionTarget;
	private readonly _collector: TypeScriptExpressionAliasCollectorContract;
	private readonly _scope_aliases: NodeReadonlyStringSetCache;
	private readonly _declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	private readonly _member_names: WeakMap<ts.Expression, string>;
	private readonly _expression_adapters: TypeScriptAstExpressionAdapterDependencies;
	private readonly _syntax: TypeScriptModuleSyntaxAdapterProtocol;
	private readonly _callable_declarations: TypeScriptModuleCallableDeclarationAdapterProtocol;

	/** Responsibilities: _cached aliases by scope_. **/
	private cached_aliases(scope: ts.Node): ReadonlySet<string> {
		const cached = this._scope_aliases.get(scope);
		if (cached !== undefined) {
			return cached;
		}
		const aliases = this._collector.collect(scope);
		this._scope_aliases.set(scope, aliases);
		return aliases;
	}

	/** Responsibilities: _expression member name lookup_. **/
	private element_access_name(expression: ts.Expression): string {
		const typescript = this._expression_adapters.typescript;
		return typescript.expression_construction.element_access_expression(expression).visit(
			(access) => {
				const argument = access.argumentExpression;
				if (argument === undefined) {
					return "";
				}
				const key = this.unwrapped(argument);
				return typescript.syntax.string_literal(key).visit(
					(literal) => literal.text,
					() =>
						typescript.syntax.plain_template_literal(key).visit(
							(literal) => literal.text,
							() => "",
						),
				);
			},
			() => "",
		);
	}

	/** Responsibilities: _enclosing scope traversal_. **/
	private scope_chain(start: ts.Node): ts.Node[] {
		const scopes: ts.Node[] = [];
		let current = start;
		while (
			!this._syntax.source_file(current).visit(
				() => true,
				() => false,
			)
		) {
			scopes.push(current);
			current = current.parent;
		}
		scopes.push(current);
		return scopes;
	}

	/** Responsibilities: _enclosing scope alias lookup_. **/
	private scope_contains_alias(identifier: ts.Identifier, start: ts.Node): boolean {
		const scopes = this.scope_chain(start);
		for (const scope of scopes) {
			const function_like = this._callable_declarations.function_like(scope).visit(
				() => true,
				() => false,
			);
			if (!function_like) {
				continue;
			}
			const aliases = this.cached_aliases(scope);
			if (aliases.has(identifier.text)) {
				return true;
			}
		}
		return this.cached_aliases(scopes.at(-1) ?? start).has(identifier.text);
	}

	/** Responsibilities: _expression alias resolver initialization_. **/
	public constructor(
		target_name: string,
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_names: ExpressionNamesContract,
		expression_adapters: TypeScriptAstExpressionAdapterDependencies,
	) {
		this._scope_aliases = new WeakMap<ts.Node, ReadonlySet<string>>();
		this._declaration_index = declaration_index;
		this._member_names = new WeakMap<ts.Expression, string>();
		this._expression_adapters = expression_adapters;
		this._syntax = expression_adapters.typescript.syntax;
		this._callable_declarations = expression_adapters.typescript.callable_declaration;
		this._target = new TypeScriptExpressionTarget(target_name, declaration_index, expression_adapters);
		this._collector = new TypeScriptExpressionAliasCollector({
			owner: this,
			declaration_index,
			member_declarations: declaration_index.member_declarations_adapter(),
			expression_names,
			expression_shape: expression_adapters.shape,
			typescript: expression_adapters.typescript,
		});
	}

	/** Responsibilities: _member name lookup_. **/
	public member_name(query: TypeScriptExpressionQuery): string {
		const cached = this._member_names.get(query.expression);
		if (cached !== undefined) {
			return cached;
		}
		const typescript = this._expression_adapters.typescript;
		let name = "";
		name = typescript.expression_shape.property_access_expression(query.expression).visit(
			(access) => access.name.text,
			() => this.element_access_name(query.expression),
		);
		this._member_names.set(query.expression, name);
		return name;
	}

	/** Responsibilities: _transparent expression resolution_. **/
	public unwrapped(expression: ts.Expression): ts.Expression {
		return this._declaration_index.normalize_expression(expression, this._target);
	}

	/** Responsibilities: _expression alias chain extension_. **/
	public append_alias(aliases: Set<string>, name: string, initializer: ts.Expression): boolean {
		const value = this.unwrapped(initializer);
		if (this._target.matches(value)) {
			if (aliases.has(name)) {
				return false;
			}
			aliases.add(name);
			return true;
		}
		if (!this._expression_adapters.shape.is_identifier(value)) {
			return false;
		}
		if (!aliases.has(value.text) || aliases.has(name)) {
			return false;
		}
		aliases.add(name);
		return true;
	}

	/** Responsibilities: _expression alias names resolution_. **/
	public names(node: ts.Node): ReadonlySet<string> {
		const names = new Set<string>();
		const scopes = this.scope_chain(node);
		for (const scope of scopes) {
			const function_like = this._callable_declarations.function_like(scope).visit(
				() => true,
				() => false,
			);
			if (function_like) {
				for (const name of this.cached_aliases(scope)) {
					names.add(name);
				}
			}
		}
		const source = scopes.at(-1) ?? node;
		for (const name of this.cached_aliases(source)) {
			names.add(name);
		}
		return names;
	}

	/** Responsibilities: _expression receiver classification_. **/
	public receiver(query: TypeScriptExpressionReceiverQuery): boolean {
		const current = this.unwrapped(query.expression);
		if (this._target.matches(current)) {
			return true;
		}
		if (!this._expression_adapters.shape.is_identifier(current)) {
			return false;
		}
		return this.scope_contains_alias(current, query.node);
	}
}
