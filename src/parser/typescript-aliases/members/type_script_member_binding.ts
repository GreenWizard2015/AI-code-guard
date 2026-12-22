import type { StringSetMap } from "src/analysis_types";
import type { NodeStringSetMapCache } from "src/cache_types";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptMemberVariableAliases } from "src/parser/typescript-aliases/members/type_script_member_variable_aliases";
import type { TypeScriptMemberBindingContract } from "src/parser/typescript-aliases/protocols";
import type { MemberAliasAccessQuery, MemberAliasCopyQuery } from "src/parser/typescript-aliases/protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { CallableStaticValueResolver } from "src/runtime_types";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptMemberAliasTarget,
	TypeScriptMemberVariableAliasesContract,
} from "src/typescript_analysis_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _member alias collection_, _static member name resolution_. **/
export class TypeScriptMemberBinding implements TypeScriptMemberBindingContract {
	private readonly _target_aliases: TypeScriptExpressionAliasesContract;
	private readonly _variable_aliases: TypeScriptMemberVariableAliasesContract;
	private readonly _static_value: CallableStaticValueResolver;
	private readonly _alias_cache: NodeStringSetMapCache;
	private readonly _declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;

	/** Responsibilities: _member expression unwrapping_. **/
	private unwrap(expression: ts.Expression): ts.Expression {
		let current = expression;
		while (true) {
			if (this._expression_wrappers.is_as_expression(current)) {
				current = current.expression;
				continue;
			}
			if (this._expression_wrappers.is_type_assertion(current)) {
				current = current.expression;
				continue;
			}
			break;
		}
		while (this._expression_wrappers.is_parenthesized_expression(current)) {
			current = current.expression;
		}
		return current;
	}

	/** Responsibilities: _member alias insertion_. **/
	private add(target: TypeScriptMemberAliasTarget, property: string): boolean {
		if (target.name === "" || property === "") {
			return false;
		}
		const existing = target.aliases.get(target.name);
		let properties: Set<string>;
		if (existing === undefined) {
			properties = new Set<string>();
		} else {
			properties = existing;
		}
		if (properties.has(property)) {
			return false;
		}
		properties.add(property);
		target.aliases.set(target.name, properties);
		return true;
	}

	/** Responsibilities: _copying aliased member names_. **/
	private copy_alias_properties(query: MemberAliasCopyQuery): boolean {
		const properties = query.target.aliases.get(query.source_name);
		if (properties === undefined) {
			return false;
		}
		let changed = false;
		for (const property of properties) {
			if (this.add(query.target, property)) {
				changed = true;
			}
		}
		return changed;
	}

	/** Responsibilities: _member access alias_. **/
	private append_access_value(query: MemberAliasAccessQuery): boolean {
		if (this._expression_shape.is_property_access(query.expression)) {
			if (!this._target_aliases.receiver({ expression: query.expression.expression, node: query.node })) {
				return false;
			}
			return this.add(query.target, this.member_name(query.expression, query.node));
		}
		if (this._expression_shape.is_element_access(query.expression)) {
			if (!this._target_aliases.receiver({ expression: query.expression.expression, node: query.node })) {
				return false;
			}
			return this.add(query.target, this.member_name(query.expression, query.node));
		}
		return false;
	}

	/** Responsibilities: _member value aliases_. **/
	private value(target: TypeScriptMemberAliasTarget, initializer: ts.Expression, node: ts.Node): boolean {
		if (target.name === "") {
			return false;
		}
		const value = this.unwrap(initializer);
		if (this._expression_shape.is_identifier(value)) {
			return this.copy_alias_properties({ target, source_name: value.text });
		}
		return this.append_access_value({ target, expression: value, node });
	}

	/** Responsibilities: _member alias fixed point_. **/
	private collect_until_stable(aliases: StringSetMap, declarations: readonly ts.VariableDeclaration[]): void {
		let changed = true;
		while (changed) {
			changed = false;
			for (const declaration of declarations) {
				if (this._variable_aliases.append({ aliases, node: declaration })) {
					changed = true;
				}
			}
		}
	}

	/** Responsibilities: _member binding initialization_. **/
	public constructor(
		target_name: string,
		static_value: CallableStaticValueResolver,
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_names: ExpressionNamesContract,
		expression_adapters: TypeScriptAstExpressionAdapterDependencies,
	) {
		this._target_aliases = new TypeScriptExpressionAliases(
			target_name,
			declaration_index,
			expression_names,
			expression_adapters,
		);
		this._static_value = static_value;
		this._alias_cache = new WeakMap<ts.Node, StringSetMap>();
		this._declaration_index = declaration_index;
		this._expression_shape = expression_adapters.shape;
		this._expression_wrappers = expression_adapters.wrappers;
		this._expression_literals = expression_adapters.literals;
		this._variable_aliases = new TypeScriptMemberVariableAliases({
			target_aliases: this._target_aliases,
			add_alias: (aliases, name, property) => this.add({ aliases, name }, property),
			append_value: (request) =>
				this.value({ aliases: request.aliases, name: request.name }, request.initializer, request.node),
			unwrap_expression: (expression) => {
				let current = expression;
				while (true) {
					if (this._expression_wrappers.is_as_expression(current)) {
						current = current.expression;
						continue;
					}
					if (this._expression_wrappers.is_type_assertion(current)) {
						current = current.expression;
						continue;
					}
					break;
				}
				while (this._expression_wrappers.is_parenthesized_expression(current)) {
					current = current.expression;
				}
				return current;
			},
			expression_names,
			expression_shape: this._expression_shape,
		});
	}

	/** Responsibilities: _member expression name_. **/
	public member_name(expression: ts.Expression, source: ts.Node): string {
		if (this._expression_shape.is_property_access(expression)) {
			return expression.name.text;
		}
		if (!this._expression_shape.is_element_access(expression)) {
			return "";
		}
		const argument = expression.argumentExpression;
		if (argument === undefined) {
			return "";
		}
		return this._expression_literals.string_like({ node: argument }).map(
			(literal) => literal.text,
			() => this._static_value(argument, source),
		);
	}

	/** Responsibilities: _member alias collection_. **/
	public collect(scope: ts.Node): StringSetMap {
		const cached = this._alias_cache.get(scope);
		if (cached !== undefined) {
			return cached;
		}
		const aliases = new Map<string, Set<string>>();
		const declarations = this._declaration_index.variable_scope(scope).member_variable_declarations();
		this.collect_until_stable(aliases, declarations);
		this._alias_cache.set(scope, aliases);
		return aliases;
	}
}
