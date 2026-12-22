import { TypeScriptPrecomputedRuleResults } from "src/core/project-context/type_script_precomputed_rule_results";
import type { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import type { PythonAstData } from "src/core/python-ast/python_ast_data";
import { SourceFileAst } from "src/linting/orchestration/runtime/file_linting/source_file_ast";
import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import { TypeScriptPrecomputedRuleResultsMode } from "src/typescript_analysis_protocols";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import type { DirectSource } from "tests/language-parity/protocols";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

/** Responsibilities: _Python source parsing_, _TypeScript source parsing_, _source resolver wiring_. **/
export class LanguageParityDirectSourceFactory {
	private readonly _python_ast_data: PythonAstData;
	private readonly _source_file_map_cache: SourceFileMapCache;

	/** Responsibilities: _direct parity source initialization_. **/
	public constructor(python_ast_data: PythonAstData, source_file_map_cache: SourceFileMapCache) {
		this._python_ast_data = python_ast_data;
		this._source_file_map_cache = source_file_map_cache;
	}

	/** Responsibilities: _direct parity source creation_. **/
	public create(file: string, text: string, python: boolean): DirectSource {
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create(file, text);
		let normalized_ast = ast_file.normalized();
		if (python) {
			normalized_ast = this._python_ast_data.source_ast(text);
		}
		const source_ast = new SourceFileAst({
			file,
			text,
			normalized_ast,
			source_file: ast_file.source_file_node(),
			source_resolver: this._source_file_map_cache.for_map(new Map()),
			traversal: new TypeScriptAstTraversal(ast_file.source_file_node(), ast_file_fixture.module_dependencies()),
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Unavailable,
				new Map(),
			),
		});
		return { ast_file, source_ast };
	}
}
