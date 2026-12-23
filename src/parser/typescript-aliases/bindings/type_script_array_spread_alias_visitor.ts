import type { TypeScriptBindingAliasesAdapterProtocol } from "src/parser/typescript-aliases/protocols";
import type { TypeScriptArrayLiteralBindingVisitorContract } from "src/parser/typescript-aliases/protocols";
import type { CallableAliasAppender, CallableExpressionNormalizer } from "src/runtime_types";
import type ts from "typescript";

/** Responsibilities: _array spread alias handling_, _unmatched visitor fallback_. **/
export class TypeScriptArraySpreadAliasVisitor implements TypeScriptArrayLiteralBindingVisitorContract<boolean> {
	private readonly _aliases: Set<string>;
	private readonly _binding: ts.BindingElement;
	private readonly _normalize_initializer: CallableExpressionNormalizer;
	private readonly _append_alias: CallableAliasAppender;
	private readonly _binding_aliases: TypeScriptBindingAliasesAdapterProtocol;

	/** Responsibilities: _spread alias state initialization_. **/
	public constructor(
		aliases: Set<string>,
		binding: ts.BindingElement,
		normalize_initializer: CallableExpressionNormalizer,
		append_alias: CallableAliasAppender,
		binding_aliases: TypeScriptBindingAliasesAdapterProtocol,
	) {
		this._aliases = aliases;
		this._binding = binding;
		this._normalize_initializer = normalize_initializer;
		this._append_alias = append_alias;
		this._binding_aliases = binding_aliases;
	}

	/** Responsibilities: _spread array element alias_. **/
	public matched(spread_array: ts.ArrayLiteralExpression): boolean {
		for (const first of spread_array.elements) {
			return this._binding_aliases.append_binding_aliases(
				this._aliases,
				this._binding.name,
				first,
				this._normalize_initializer,
				this._append_alias,
			);
		}
		return false;
	}

	/** Responsibilities: _non-array spread result_. **/
	public unmatched(): boolean {
		return false;
	}
}
