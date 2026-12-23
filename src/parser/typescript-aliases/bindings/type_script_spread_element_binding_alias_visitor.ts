import { TypeScriptArraySpreadAliasVisitor } from "src/parser/typescript-aliases/bindings/type_script_array_spread_alias_visitor";
import type { TypeScriptSpreadElementBindingAliasVisitorOptions } from "src/parser/typescript-aliases/bindings/type_script_spread_element_binding_alias_visitor_types";
import type { TypeScriptSpreadElementBindingVisitorContract } from "src/parser/typescript-aliases/protocols";
import type { TypeScriptBindingAliasesAdapterProtocol } from "src/parser/typescript-aliases/protocols";
import type { CallableAliasAppender, CallableExpressionNormalizer } from "src/runtime_types";
import type ts from "typescript";

/** Responsibilities: _spread binding aliases_, _array spread dispatch_. **/
export class TypeScriptSpreadElementBindingAliasVisitor
	implements TypeScriptSpreadElementBindingVisitorContract<boolean>
{
	private readonly _aliases: Set<string>;
	private readonly _binding: ts.BindingElement;
	private readonly _value: ts.Expression;
	private readonly _normalize_initializer: CallableExpressionNormalizer;
	private readonly _append_alias: CallableAliasAppender;
	private readonly _binding_aliases: TypeScriptBindingAliasesAdapterProtocol;

	/** Responsibilities: _spread alias initialization_. **/
	public constructor(options: TypeScriptSpreadElementBindingAliasVisitorOptions) {
		this._aliases = options.aliases;
		this._binding = options.binding;
		this._value = options.value;
		this._normalize_initializer = options.normalize_initializer;
		this._append_alias = options.append_alias;
		this._binding_aliases = options.binding_aliases;
	}

	/** Responsibilities: _spread element array alias_. **/
	public matched(spread_element: ts.SpreadElement): boolean {
		const spread = this._normalize_initializer(spread_element.expression);
		const visitor = new TypeScriptArraySpreadAliasVisitor(
			this._aliases,
			this._binding,
			this._normalize_initializer,
			this._append_alias,
			this._binding_aliases,
		);
		return this._binding_aliases.array_literal(spread, visitor);
	}

	/** Responsibilities: _ordinary binding alias_. **/
	public unmatched(): boolean {
		return this._binding_aliases.append_binding_aliases(
			this._aliases,
			this._binding.name,
			this._value,
			this._normalize_initializer,
			this._append_alias,
		);
	}
}
