import type {
	AliasedMemberKeyQuery,
	ResolvedMemberKeyQuery,
} from "src/rules/typescript/syntax-rules/ast/verifier/inherited-state/types";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { PrivateMemberKeysContract } from "src/shared_services_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptStaticArrayKeysContract,
	TypeScriptStaticKeyAliasesContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _literal member resolution_, _aliased key resolution_. **/
export class PrivateMemberKeys implements PrivateMemberKeysContract {
	private readonly _static_expression_values: StaticExpressionValuesContract;
	private readonly _static_key_aliases: TypeScriptStaticKeyAliasesContract;
	private readonly _static_array_keys: TypeScriptStaticArrayKeysContract;
	private readonly _expression_adapters: TypeScriptAstExpressionAdapterDependencies;

	/** Responsibilities: _single wrapper removal_. **/
	private wrapper_expression(expression: ts.Expression): ts.Expression {
		if (this._expression_adapters.wrappers.is_parenthesized_expression(expression)) {
			return expression.expression;
		}
		if (this._expression_adapters.wrappers.is_non_null(expression)) {
			return expression.expression;
		}
		if (this._expression_adapters.wrappers.is_as_expression(expression)) {
			return expression.expression;
		}
		if (this._expression_adapters.wrappers.is_type_assertion(expression)) {
			return expression.expression;
		}
		if (this._expression_adapters.wrappers.is_satisfies_expression(expression)) {
			return expression.expression;
		}
		return expression;
	}

	/** Responsibilities: _literal key resolution_. **/
	private literal_key(expression: ts.Expression): string {
		if (this._expression_adapters.literals.is_string_literal(expression)) {
			return expression.text;
		}
		const template = this._expression_adapters.literals.static_template({ node: expression });
		return template.map(
			(node) => node.text,
			() => "",
		);
	}

	/** Responsibilities: _alias key classification_. **/
	private alias_key(query: AliasedMemberKeyQuery): string {
		const scalar_key = this._static_expression_values.value(query.key, query.access);
		if (scalar_key !== "") {
			return scalar_key;
		}
		return this._static_key_aliases.object_property(query.key, query.access);
	}

	/** Responsibilities: _aliased key resolution_. **/
	private preferred_key(query: AliasedMemberKeyQuery): string {
		const literal = this.literal_key(query.key);
		if (literal !== "") {
			return literal;
		}
		return this.alias_key(query);
	}

	/** Responsibilities: _element access wrapper removal_. **/
	private unwrapped_key(argument: ts.Expression): ts.Expression {
		let key = argument;
		while (true) {
			const unwrapped = this.wrapper_expression(key);
			if (unwrapped === key) {
				break;
			}
			key = unwrapped;
		}
		return key;
	}

	/** Responsibilities: _element key resolution_. **/
	private resolved_access_key(query: ResolvedMemberKeyQuery): string {
		const key = this.unwrapped_key(query.argument);
		const preferred = this.preferred_key({ key, access: query.access });
		if (preferred !== "") {
			return preferred;
		}
		return this._static_array_keys.value({ expression: key, source: query.access });
	}

	/** Responsibilities: _static key dependency initialization_. **/
	public constructor(
		static_expression_values: StaticExpressionValuesContract,
		static_key_aliases: TypeScriptStaticKeyAliasesContract,
		static_array_keys: TypeScriptStaticArrayKeysContract,
		expression_adapters: TypeScriptAstExpressionAdapterDependencies,
	) {
		this._static_expression_values = static_expression_values;
		this._static_array_keys = static_array_keys;
		this._static_key_aliases = static_key_aliases;
		this._expression_adapters = expression_adapters;
	}

	/** Responsibilities: _private member name resolution_. **/
	public member_name(member: ts.ClassElement, source_file: ts.SourceFile): string {
		if (member.name === undefined) {
			return "";
		}
		return member.name.getText(source_file);
	}

	/** Responsibilities: _element member key resolution_. **/
	public access_key(access: ts.ElementAccessExpression): string {
		const argument = access.argumentExpression;
		if (argument === undefined) {
			return "";
		}
		return this.resolved_access_key({ access, argument });
	}
}
