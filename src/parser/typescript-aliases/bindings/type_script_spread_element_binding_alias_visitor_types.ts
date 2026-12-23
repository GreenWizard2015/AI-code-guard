import type { TypeScriptBindingAliasesAdapterProtocol } from "src/parser/typescript-aliases/protocols";
import type { CallableAliasAppender, CallableExpressionNormalizer } from "src/runtime_types";
import type ts from "typescript";

export type TypeScriptSpreadElementBindingAliasVisitorOptions = {
	readonly aliases: Set<string>;
	readonly binding: ts.BindingElement;
	readonly value: ts.Expression;
	readonly normalize_initializer: CallableExpressionNormalizer;
	readonly append_alias: CallableAliasAppender;
	readonly binding_aliases: TypeScriptBindingAliasesAdapterProtocol;
};
