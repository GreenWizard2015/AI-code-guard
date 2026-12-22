import type { TypeScriptSourceTokenKind } from "src/rules/typescript/syntax-rules/ast/types";
import type {
	TypeScriptExpressionToken,
	TypeScriptSourceTextToken,
	TypeScriptSourceTokenScannerAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _expression token scanning_, _source token scanning_. **/
export class TypeScriptScannerAdapter implements TypeScriptSourceTokenScannerAdapterProtocol {
	/** Responsibilities: _source token classification_. **/
	private token_kind(token: ts.SyntaxKind): TypeScriptSourceTokenKind {
		switch (token) {
			case ts.SyntaxKind.SingleLineCommentTrivia:
			case ts.SyntaxKind.MultiLineCommentTrivia:
				return "comment";
			case ts.SyntaxKind.StringLiteral:
			case ts.SyntaxKind.NoSubstitutionTemplateLiteral:
			case ts.SyntaxKind.TemplateHead:
			case ts.SyntaxKind.TemplateMiddle:
			case ts.SyntaxKind.TemplateTail:
				return "string";
			default:
				return "other";
		}
	}

	/** Responsibilities: _expression token scanning_. **/
	public expression_tokens(source_text: string): readonly TypeScriptExpressionToken[] {
		const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, source_text);
		const tokens: TypeScriptExpressionToken[] = [];
		let token = scanner.scan();
		while (token !== ts.SyntaxKind.EndOfFileToken) {
			tokens.push({ kind: token, text: scanner.getTokenText(), value: scanner.getTokenValue() });
			token = scanner.scan();
		}
		return tokens;
	}

	/** Responsibilities: _source token collection_. **/
	public tokens(source_text: string): readonly TypeScriptSourceTextToken[] {
		const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, source_text);
		const tokens: TypeScriptSourceTextToken[] = [];
		let token = scanner.scan();
		while (token !== ts.SyntaxKind.EndOfFileToken) {
			const kind = this.token_kind(token);
			if (kind !== "other") {
				tokens.push({ start: scanner.getTokenPos(), end: scanner.getTextPos(), kind });
			}
			token = scanner.scan();
		}
		return tokens;
	}
}
