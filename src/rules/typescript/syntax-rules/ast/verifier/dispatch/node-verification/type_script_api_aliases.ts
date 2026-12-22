import type { TypeScriptApiAliasesAdapterProtocol } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/types";

/** Responsibilities: _API alias lookup_, _canonical API naming_. **/
export class TypeScriptApiAliases implements TypeScriptApiAliasesAdapterProtocol {
	private readonly _aliases: Map<string, string>;

	/** Responsibilities: _alias mapping initialization_. **/
	public constructor() {
		this._aliases = new Map<string, string>([
			["isArrayLiteral", "isArrayLiteralExpression"],
			["isElementAccess", "isElementAccessExpression"],
			["isObjectLiteral", "isObjectLiteralExpression"],
			["isPropertyAccess", "isPropertyAccessExpression"],
			["isShorthandAssignment", "isShorthandPropertyAssignment"],
			["isNonNull", "isNonNullExpression"],
			["isPostfixUnary", "isPostfixUnaryExpression"],
			["isPrefixUnary", "isPrefixUnaryExpression"],
			["isTypeAssertion", "isTypeAssertionExpression"],
			["isTypeOf", "isTypeOfExpression"],
			["isForIn", "isForInStatement"],
			["isForOf", "isForOfStatement"],
			["isArrayPattern", "isArrayBindingPattern"],
			["isObjectPattern", "isObjectBindingPattern"],
			["isDeclarationList", "isVariableDeclarationList"],
			["isTypeAlias", "isTypeAliasDeclaration"],
			["isTypeLiteral", "isTypeLiteralNode"],
			["isArrayType", "isArrayTypeNode"],
			["isIntersectionType", "isIntersectionTypeNode"],
			["isLiteralType", "isLiteralTypeNode"],
			["isParenthesizedType", "isParenthesizedTypeNode"],
			["isTypeReference", "isTypeReferenceNode"],
			["isUnionType", "isUnionTypeNode"],
		]);
	}

	/** Responsibilities: _API name canonicalization_. **/
	public canonical_name(name: string): string {
		return this._aliases.get(name) ?? name;
	}

	/** Responsibilities: _API alias matching_. **/
	public matches(api_name: string, candidate_name: string): boolean {
		return api_name === this.canonical_name(candidate_name);
	}
}
