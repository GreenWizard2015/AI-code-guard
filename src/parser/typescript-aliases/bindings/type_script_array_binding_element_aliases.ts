import type { BindingAliasTraversalContract } from "src/parser/typescript-aliases/protocols";
import type { TypeScriptBindingAliasesAdapterProtocol } from "src/parser/typescript-aliases/protocols";
import { TypeScriptSpreadElementBindingAliasVisitor } from "src/parser/typescript-aliases/bindings/type_script_spread_element_binding_alias_visitor";
import type { CallableAliasAppender, CallableExpressionNormalizer } from "src/runtime_types";
import ts from "typescript";

/** Responsibilities: _array binding element state_, _array alias traversal_. **/
export class TypeScriptArrayBindingElementAliases implements BindingAliasTraversalContract {
	private readonly _binding: ts.BindingElement;
	private readonly _value: ts.Expression;
	private readonly _binding_aliases: TypeScriptBindingAliasesAdapterProtocol;

	/** Responsibilities: _array binding element initialization_. **/
	public constructor(
		binding: ts.BindingElement,
		value: ts.Expression,
		binding_aliases: TypeScriptBindingAliasesAdapterProtocol,
	) {
		this._binding = binding;
		this._value = value;
		this._binding_aliases = binding_aliases;
	}

	/** Responsibilities: _array binding element aliases_. **/
	public append(
		aliases: Set<string>,
		normalize_initializer: CallableExpressionNormalizer,
		append_alias: CallableAliasAppender,
	): boolean {
		if (this._binding.dotDotDotToken || this._value.kind === ts.SyntaxKind.OmittedExpression) {
			return false;
		}
		const visitor = new TypeScriptSpreadElementBindingAliasVisitor(
			{
				aliases,
				binding: this._binding,
				value: this._value,
				normalize_initializer,
				append_alias,
				binding_aliases: this._binding_aliases,
			},
		);
		return this._binding_aliases.spread_element(this._value, visitor);
	}
}
