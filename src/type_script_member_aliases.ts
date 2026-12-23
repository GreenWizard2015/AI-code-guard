import type { StringSetMap } from "src/analysis_types";
import type { NodeStringSetMapCache } from "src/cache_types";
import { TypeScriptMemberBinding } from "src/parser/typescript-aliases/members/type_script_member_binding";
import type {
	TypeScriptMemberBindingContract,
	TypeScriptStaticExpressionNodeQuery,
} from "src/parser/typescript-aliases/protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { CallableStaticValueResolver } from "src/runtime_types";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptExpressionReceiverQuery,
	TypeScriptMemberAliasesContract,
	TypeScriptNamedMemberAliasQuery,
	TypeScriptObjectAliasDeclarationIndexContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _member alias matching_, _property alias resolution_. **/
export class TypeScriptMemberAliases implements TypeScriptMemberAliasesContract {
	private readonly _bindings: TypeScriptMemberBindingContract;
	private readonly _property_cache: NodeStringSetMapCache;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _member alias scope collection_. **/
	private scope_nodes(query: TypeScriptStaticExpressionNodeQuery): ts.Node[] {
		const scopes: ts.Node[] = [];
		let current = query.node;
		while (
			this._typescript.syntax.source_file(current).visit(
				() => false,
				() => true,
			)
		) {
			if (this._typescript.callable_declaration.function_like(current)) {
				scopes.push(current);
			}
			current = current.parent;
		}
		scopes.push(current);
		return scopes;
	}

	/** Responsibilities: _member cache owner_. **/
	private cache_owner(node: ts.Node): ts.Node {
		let current = node;
		while (
			this._typescript.syntax.source_file(current).visit(
				() => false,
				() => true,
			)
		) {
			if (this._typescript.callable_declaration.function_like(current)) {
				return current;
			}
			current = current.parent;
		}
		return current;
	}

	/** Responsibilities: _member alias names resolution_. **/
	private properties(query: TypeScriptExpressionReceiverQuery): StringSetMap {
		const cache_owner = this.cache_owner(query.node);
		const cached = this._property_cache.get(cache_owner);
		if (cached !== undefined) {
			return cached;
		}
		const scopes = this.scope_nodes({ node: query.node });
		const aliases = new Map<string, Set<string>>();
		for (const scope of scopes) {
			const collected = this._bindings.collect(scope);
			this.merge(aliases, collected);
		}
		this._property_cache.set(cache_owner, aliases);
		return aliases;
	}

	/** Responsibilities: _alias map merging_. **/
	private merge(target: StringSetMap, source: StringSetMap): void {
		for (const [name, properties] of source) {
			const existing = target.get(name);
			let known: Set<string>;
			if (existing === undefined) {
				known = new Set<string>();
			} else {
				known = existing;
			}
			for (const property of properties) {
				known.add(property);
			}
			target.set(name, known);
		}
	}

	/** Responsibilities: _member alias resolver initialization_. **/
	public constructor(
		target_name: string,
		static_value: CallableStaticValueResolver,
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_names: ExpressionNamesContract,
		expression_adapters: TypeScriptAstExpressionAdapterDependencies,
	) {
		this._property_cache = new WeakMap<ts.Node, StringSetMap>();
		this._typescript = expression_adapters.typescript;
		this._bindings = new TypeScriptMemberBinding(
			target_name,
			static_value,
			declaration_index,
			expression_names,
			expression_adapters,
		);
	}

	/** Responsibilities: _member alias classification_. **/
	public member(query: TypeScriptExpressionReceiverQuery): boolean {
		const identifier = this._typescript.syntax.identifier(query.expression).visit(
			(expression) => expression,
			() => undefined,
		);
		if (identifier === undefined) {
			return false;
		}
		const properties = this.properties(query);
		return properties.has(identifier.text);
	}

	/** Responsibilities: _named member alias classification_. **/
	public property(query: TypeScriptNamedMemberAliasQuery): boolean {
		return this._typescript.syntax.identifier(query.expression).visit(
			(expression) => {
				const properties = this.properties(query).get(expression.text);
				if (properties === undefined) {
					return false;
				}
				return properties.has(query.name);
			},
			() => false,
		);
	}
}
