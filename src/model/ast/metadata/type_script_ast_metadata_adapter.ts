import ts from "typescript";
import type { TypeScriptAstMetadataAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _diagnostic message normalization_, _declaration documentation_. **/
export class TypeScriptAstMetadataAdapter implements TypeScriptAstMetadataAdapterProtocol {
	private readonly _documentation_cache: WeakMap<ts.Node, string>;

	/** Responsibilities: _documentation text lookup_. **/
	private uncached_documentation_text(node: ts.Node, source_file: ts.SourceFile): string {
		for (const comment of ts.getJSDocCommentsAndTags(node)) {
			if (ts.isJSDoc(comment)) {
				return comment.getText(source_file);
			}
		}
		return "";
	}

	/** Responsibilities: _metadata cache initialization_. **/
	public constructor() {
		this._documentation_cache = new WeakMap<ts.Node, string>();
	}

	/** Responsibilities: _statement classification_. **/
	public is_statement(node: ts.Node): node is ts.Statement {
		return ts.isStatement(node);
	}

	/** Responsibilities: _diagnostic message flattening_. **/
	public flatten_diagnostic_chain(message: ts.DiagnosticMessageChain, newline: string): string {
		return ts.flattenDiagnosticMessageText(message, newline);
	}

	/** Responsibilities: _diagnostic text flattening_. **/
	public flatten_diagnostic_text(message: string, newline: string): string {
		return ts.flattenDiagnosticMessageText(message, newline);
	}

	/** Responsibilities: _declaration documentation extraction_. **/
	public documentation_text(node: ts.Node, source_file: ts.SourceFile): string {
		const cached = this._documentation_cache.get(node);
		if (cached !== undefined) {
			return cached;
		}
		const text = this.uncached_documentation_text(node, source_file);
		this._documentation_cache.set(node, text);
		return text;
	}
}
