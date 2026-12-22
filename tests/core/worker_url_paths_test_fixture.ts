import type { WorkerUrlPaths } from "src/core/worker_url_paths";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";


/** Responsibilities: _worker URL test setup_, _TypeScript AST adapter construction_. **/
export class WorkerUrlPathsTestFixture {
	/** Responsibilities: _worker entry path extraction_. **/
	public paths_for(source_text: string, worker_url_paths: WorkerUrlPaths): readonly string[] {
		const adapter_factory = new TypeScriptAstAdapters();
		const adapters = adapter_factory.dependencies();
		const source_file = adapters.compiler.source_files.source_file(
			"worker.ts",
			source_text,
			true,
			"typescript",
		);
		const final_statement = source_file.statements.at(-1);
		if (final_statement === undefined) {
			return [];
		}
		const statement_expression = adapters.typescript.expression_shape.expression_statement(final_statement).visit(
			(statement) => statement.expression,
			() => undefined,
		);
		if (statement_expression === undefined) {
			return [];
		}
		const request = adapters.typescript.expression_construction.call_expression(statement_expression).visit(
			(call) => call,
			() => undefined,
		);
		if (request === undefined) {
			return [];
		}
		return worker_url_paths.entry_paths({ expression: request, source_file });
	}
}
