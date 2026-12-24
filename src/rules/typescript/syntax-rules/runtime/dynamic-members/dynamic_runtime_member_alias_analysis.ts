import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptStaticArrayKeys } from "src/parser/typescript-aliases/callables/static-array/type_script_static_array_keys";
import { DynamicObjectMemberAliases } from "src/parser/typescript-aliases/members/dynamic_object_member_aliases";
import type { DynamicMemberAliasSite } from "src/rules/typescript/syntax-rules/runtime/dynamic-members/types";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { DynamicObjectMemberAliasesContract } from "src/runtime_protocols";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import { TypeScriptMemberAliases } from "src/type_script_member_aliases";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type { TypeScriptMemberAliasesContract } from "src/typescript_runtime_protocols";

/** Responsibilities: _dynamic member alias state_, _alias-backed receiver recognition_. **/
export class DynamicRuntimeMemberAliasAnalysis {
	private readonly _dynamic_object_aliases: DynamicObjectMemberAliasesContract;
	private readonly _proxy_object_aliases: DynamicObjectMemberAliasesContract;
	private readonly _reflect_member_aliases: TypeScriptMemberAliasesContract;
	private readonly _proxy_member_aliases: TypeScriptMemberAliasesContract;
	private readonly _object_member_aliases: TypeScriptMemberAliasesContract;
	private readonly _reflect_aliases: TypeScriptExpressionAliasesContract;
	private readonly _proxy_aliases: TypeScriptExpressionAliasesContract;

	/** Responsibilities: _dynamic object receiver aliases_. **/
	private object_receiver_alias(object_receiver_site: DynamicMemberAliasSite): boolean {
		if (
			this._dynamic_object_aliases.receiver({
				expression: object_receiver_site.expression,
				source: object_receiver_site.node,
			})
		) {
			return true;
		}
		return this._proxy_object_aliases.receiver({
			expression: object_receiver_site.expression,
			source: object_receiver_site.node,
		});
	}

	/** Responsibilities: _named receiver aliases_. **/
	private named_receiver_alias(named_receiver_site: DynamicMemberAliasSite): boolean {
		if (
			this._reflect_aliases.receiver({
				expression: named_receiver_site.expression,
				node: named_receiver_site.node,
			})
		) {
			return true;
		}
		return this._proxy_aliases.receiver({
			expression: named_receiver_site.expression,
			node: named_receiver_site.node,
		});
	}

	/** Responsibilities: _dynamic alias state initialization_. **/
	public constructor(
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_names: ExpressionNamesContract,
		static_expression_values: StaticExpressionValuesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		const static_array_keys = new TypeScriptStaticArrayKeys(
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		this._dynamic_object_aliases = new DynamicObjectMemberAliases(
			"Reflect",
			static_array_keys,
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		this._proxy_object_aliases = new DynamicObjectMemberAliases(
			"Proxy",
			static_array_keys,
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		const member_alias = (owner: string): TypeScriptMemberAliasesContract =>
			new TypeScriptMemberAliases(
				owner,
				(expression, node) => static_expression_values.value(expression, node),
				declaration_index,
				expression_names,
				ast_adapters.expressions,
			);
		this._reflect_member_aliases = member_alias("Reflect");
		this._proxy_member_aliases = member_alias("Proxy");
		this._object_member_aliases = member_alias("Object");
		this._reflect_aliases = new TypeScriptExpressionAliases(
			"Reflect",
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		this._proxy_aliases = new TypeScriptExpressionAliases(
			"Proxy",
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
	}

	/** Responsibilities: _dynamic receiver alias recognition_. **/
	public direct_receiver(receiver_site: DynamicMemberAliasSite): boolean {
		if (this.object_receiver_alias(receiver_site)) {
			return true;
		}
		return this.named_receiver_alias(receiver_site);
	}

	/** Responsibilities: _dynamic owner alias recognition_. **/
	public owner(owner_site: DynamicMemberAliasSite, member_name: string, known_owners: ReadonlySet<string>): boolean {
		return known_owners.has(member_name) || this.direct_receiver(owner_site);
	}

	/** Responsibilities: _dynamic member alias recognition_. **/
	public member(member_site: DynamicMemberAliasSite): boolean {
		if (
			this._reflect_member_aliases.member({
				expression: member_site.expression,
				node: member_site.node,
			})
		) {
			return true;
		}
		if (
			this._proxy_member_aliases.member({
				expression: member_site.expression,
				node: member_site.node,
			})
		) {
			return true;
		}
		return this._object_member_aliases.member({
			expression: member_site.expression,
			node: member_site.node,
		});
	}

	/** Responsibilities: _proxy receiver alias recognition_. **/
	public proxy_receiver(proxy_site: DynamicMemberAliasSite): boolean {
		return this._proxy_aliases.receiver({
			expression: proxy_site.expression,
			node: proxy_site.node,
		});
	}
}
