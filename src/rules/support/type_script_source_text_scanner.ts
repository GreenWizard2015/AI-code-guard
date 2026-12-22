import type { SourceTextOccurrence } from "src/model_types";
import type {
	TypeScriptSourceTextToken,
	TypeScriptSourceTokenScannerAdapterProtocol,
	} from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _TypeScript source comments_, _TypeScript string literals_. **/
export class TypeScriptSourceTextScanner {
	private readonly _source_text: string;
	private readonly _token_scanner: TypeScriptSourceTokenScannerAdapterProtocol;

	/** Responsibilities: _source newline totals_. **/
	private line_breaks(start: number, end: number): number {
		let count = 0;
		let line_break = this._source_text.indexOf("\n", start);
		while (line_break >= 0 && line_break < end) {
			count += 1;
			line_break = this._source_text.indexOf("\n", line_break + 1);
		}
		return count;
	}

	/** Responsibilities: _source token traversal_, _source token positions_. **/
	private scan_tokens(): SourceTextOccurrence[] {
		const occurrences: SourceTextOccurrence[] = [];
		let line = 1;
		let position = 0;
		for (const token of this._token_scanner.tokens(this._source_text)) {
			line += this.line_breaks(position, token.start);
			this.append_token(token, line, occurrences);
			line += this.line_breaks(token.start, token.end);
			position = token.end;
		}
		return occurrences;
	}

	/** Responsibilities: _source token classification_. **/
	private append_token(
		token: TypeScriptSourceTextToken,
		line: number,
		occurrences: SourceTextOccurrence[],
	): void {
		const { start, end } = token;
		const column = start - this._source_text.lastIndexOf("\n", start - 1) - 1;
		occurrences.push({ line, text: this._source_text.slice(start, end), kind: token.kind, column });
	}

	/** Responsibilities: _TypeScript scanner source ownership_. **/
	public constructor(source_text: string, token_scanner: TypeScriptSourceTokenScannerAdapterProtocol) {
		this._source_text = source_text;
		this._token_scanner = token_scanner;
	}

	/** Responsibilities: _TypeScript source token scanning_. **/
	public scan(): SourceTextOccurrence[] {
		if (this._source_text.length === 0) {
			return [];
		}
		const occurrences = this.scan_tokens();
		occurrences.sort((left, right) => left.line - right.line);
		return occurrences;
	}

	/** Responsibilities: _TypeScript comment scanning_. **/
	public scan_comments(): SourceTextOccurrence[] {
		return this.scan().filter((occurrence) => occurrence.kind === "comment");
	}
}
