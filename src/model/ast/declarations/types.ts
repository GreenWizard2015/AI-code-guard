import type { NamedSymbolOptions } from "src/parser/types";
import type { AstVisibility, NamedSymbol, NamedSymbolKind } from "src/types";
import type ts from "typescript";

/** Responsibilities: _named symbol definition_. **/
export type NamedSymbolDefinition = {
	readonly name: string;
	readonly declaration: ts.Node;
	readonly kind: NamedSymbolKind;
	readonly options: NamedSymbolOptions;
};

/** Responsibilities: _declaration name lookup result_. **/
export type TypeScriptDeclarationNameLookup = {
	readonly matched: boolean;
	readonly node: ts.Node;
};

/** Responsibilities: _named symbol metadata operations_. **/
export interface NamedSymbolMetadataContract {
	declaration_visibility(declaration: ts.MethodDeclaration): AstVisibility;
	symbol(definition: NamedSymbolDefinition): NamedSymbol;
}
