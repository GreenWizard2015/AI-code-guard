import type {
	StoredAliasDeclarationIndexContract,
	TypeScriptStoredBindCallContract,
	TypeScriptStoredBindCallOptions,
} from "src/parser/analysis/protocols";
import type { CallableStaticValueResolver } from "src/runtime_types";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptMemberAliasesContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _bind invocation analysis_, _member classification_. **/
export class TypeScriptStoredBindCall implements TypeScriptStoredBindCallContract {
	private readonly _alias_declarations: StoredAliasDeclarationIndexContract;
	private readonly _bind_name: string;
	private readonly _expression: ts.Expression;
	private readonly _member_aliases: TypeScriptMemberAliasesContract;
	private readonly _node: ts.CallExpression;
	private readonly _static_value: CallableStaticValueResolver;
	private readonly _expressions: TypeScriptAstExpressionAdapterDependencies;

	/** Responsibilities: _element member chain resolution_. **/
	private element_member_chain(expression: ts.ElementAccessExpression): string[] {
		const argument = expression.argumentExpression;
		const string_like = this._expressions.literals.string_like({ node: argument });
		const chain = this.static_member_chain(expression.expression);
		const member_chain = string_like.map(
			(node) => [...chain, node.text],
			() => [],
		);
		return member_chain;
	}

	/** Responsibilities: _named member chain resolution_. **/
	private named_member_chain(expression: ts.PropertyAccessExpression): string[] {
		const chain = this.static_member_chain(expression.expression);
		chain.push(expression.name.text);
		return chain;
	}

	/** Responsibilities: _static member chain resolution_. **/
	private static_member_chain(expression: ts.Expression): string[] {
		if (this._expressions.shape.is_identifier(expression)) {
			return [expression.text];
		}
		if (this._expressions.shape.is_property_access(expression)) {
			return this.named_member_chain(expression);
		}
		if (!this._expressions.shape.is_element_access(expression)) {
			return [];
		}
		return this.element_member_chain(expression);
	}

	/** Responsibilities: _Function bind invocation_. **/
	private function_bind_call(): boolean {
		const call_target = this._node.expression;
		if (!this._expressions.shape.is_property_access(call_target)) {
			return false;
		}
		if (call_target.name.text !== "call") {
			return false;
		}
		return this.static_member_chain(call_target.expression).join(".") === "Function.prototype.bind";
	}

	/** Responsibilities: _member alias forwarding_. **/
	private stored_forwarding(): boolean {
		const call_target = this._node.expression;
		if (!this._expressions.shape.is_property_access(call_target)) {
			return false;
		}
		if (call_target.name.text !== "call" && call_target.name.text !== "apply") {
			return false;
		}
		return this.stored_member(call_target.expression);
	}

	/** Responsibilities: _bind member classification_. **/
	private bind_member(): boolean {
		if (this._expressions.shape.is_identifier(this._expression)) {
			return this._alias_declarations.member_alias_property(
				this._expression,
				this._node,
				this._bind_name,
				this._member_aliases,
			);
		}
		if (this._expressions.shape.is_property_access(this._expression)) {
			return this._expression.name.text === this._bind_name;
		}
		if (!this._expressions.shape.is_element_access(this._expression)) {
			return false;
		}
		if (this._expression.argumentExpression === undefined) {
			return false;
		}
		return this._static_value(this._expression.argumentExpression, this._node) === this._bind_name;
	}

	/** Responsibilities: _call context setup_. **/
	public constructor(options: TypeScriptStoredBindCallOptions) {
		this._alias_declarations = options.alias_declarations;
		this._bind_name = "bind";
		this._expression = options.expression;
		this._member_aliases = options.member_aliases;
		this._node = options.node;
		this._static_value = options.static_value;
		this._expressions = options.expressions;
	}

	/** Responsibilities: _bind member aliases_. **/
	public stored_member(member: ts.Expression): boolean {
		if (this._expressions.shape.is_identifier(member)) {
			return this._alias_declarations.member_alias_property(member, this._node, this._bind_name, this._member_aliases);
		}
		if (this._expressions.shape.is_property_access(member)) {
			if (member.name.text !== this._bind_name) {
				return this._alias_declarations.member_alias_property(
					member.expression,
					this._node,
					member.name.text,
					this._member_aliases,
				);
			}
			return true;
		}
		return this._expressions.shape.is_element_access(member);
	}

	/** Responsibilities: _bind call classification_. **/
	public matches(): boolean {
		if (this.bind_member()) {
			return true;
		}
		if (this.function_bind_call()) {
			return true;
		}
		return this.stored_forwarding();
	}
}
