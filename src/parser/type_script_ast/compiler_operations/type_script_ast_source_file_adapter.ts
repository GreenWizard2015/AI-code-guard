import ts from "typescript";
import { TYPESCRIPT_JSX_SOURCE_KIND } from "src/constants";
import type {
	TypeScriptSourceKind,
	TypeScriptWorkerSourceFileAdapterProtocol,
	TypeScriptWorkerSourceFileResult,
} from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _source file parsing_, _worker failure classification_. **/
export class TypeScriptAstSourceFileAdapter implements TypeScriptWorkerSourceFileAdapterProtocol {
	/** Responsibilities: _worker TypeScript transpilation_. **/
	private worker_transpilation(
		source_text: string,
		file_name: string,
		source_kind: TypeScriptSourceKind,
	): ts.TranspileOutput {
		let transpile_file_name = file_name;
		if (source_kind === TYPESCRIPT_JSX_SOURCE_KIND) {
			transpile_file_name = `${file_name}.tsx`;
		}
		return ts.transpileModule(source_text, {
			compilerOptions: {
				jsx: ts.JsxEmit.Preserve,
				target: ts.ScriptTarget.Latest,
			},
			fileName: transpile_file_name,
			reportDiagnostics: true,
		});
	}

	/** Responsibilities: _source-file construction_. **/
	public source_file(
		parsed_file_name: string,
		source_text: string,
		set_parent_nodes: boolean,
		kind: TypeScriptSourceKind,
	): ts.SourceFile {
		let script_kind = ts.ScriptKind.TS;
		if (kind === TYPESCRIPT_JSX_SOURCE_KIND) {
			script_kind = ts.ScriptKind.TSX;
		}
		return ts.createSourceFile(parsed_file_name, source_text, ts.ScriptTarget.Latest, set_parent_nodes, script_kind);
	}

	/** Responsibilities: _worker source parsing_. **/
	public worker_source_file(
		worker_file_name: string,
		worker_source_text: string,
		set_parent_nodes: boolean,
		kind: TypeScriptSourceKind,
	): TypeScriptWorkerSourceFileResult {
		void set_parent_nodes;
		const transpilation = this.worker_transpilation(worker_source_text, worker_file_name, kind);
		for (const parse_diagnostic of transpilation.diagnostics ?? []) {
			if (parse_diagnostic.category !== ts.DiagnosticCategory.Error) {
				continue;
			}
			const message = ts.flattenDiagnosticMessageText(parse_diagnostic.messageText, "\n");
			return { status: "failure", name: worker_file_name, message, stack: "" };
		}
		return { status: "parsed", name: "", message: "", stack: "" };
	}
}
