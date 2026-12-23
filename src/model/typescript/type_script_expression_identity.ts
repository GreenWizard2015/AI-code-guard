import type { JestExpressionIdentityContract } from "src/model/protocols";
import type { TypeScriptSourceTokenScannerAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _expression tokenization_, _structural equality comparison_. **/
export class TypeScriptExpressionIdentity implements JestExpressionIdentityContract {
	private readonly _values: WeakMap<ts.Node, string>;
	private readonly _source_text_scanner: TypeScriptSourceTokenScannerAdapterProtocol;

	/** Responsibilities: _expression token scanning_. **/
	private tokens(node: ts.Node): string[] {
		const source_file = node.getSourceFile();
		return this._source_text_scanner
			.expression_tokens(node.getText(source_file))
			.map((token) => `${token.kind}:${token.text}`);
	}

	/** Responsibilities: _identity cache initialization_. **/
	public constructor(source_text_scanner: TypeScriptSourceTokenScannerAdapterProtocol) {
		this._values = new WeakMap<ts.Node, string>();
		this._source_text_scanner = source_text_scanner;
	}

	/** Responsibilities: _expression token identity_. **/
	public value(node: ts.Node): string {
		const cached = this._values.get(node);
		if (cached !== undefined) {
			return cached;
		}
		const value = this.tokens(node).join("|");
		this._values.set(node, value);
		return value;
	}

	/** Responsibilities: _expression identity comparison_. **/
	public equal(left: ts.Node, right: ts.Node): boolean {
		return this.value(left) === this.value(right);
	}
}
