import { resolve } from "node:path";
import { PYTHON_LANGUAGE } from "src/constants";
import { AstModel } from "src/core/ast_model";
import { LintFileName } from "src/core/context/lint_file_name";
import { TypeScriptPrecomputedRuleResults } from "src/core/project-context/type_script_precomputed_rule_results";
import type { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { SourceFileAst } from "src/linting/orchestration/runtime/file_linting/source_file_ast";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import type { LintSourceRecordData } from "src/source_types";
import { TypeScriptPrecomputedRuleResultsMode } from "src/typescript_analysis_protocols";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

/** Responsibilities: _Python AST scenario_, _source record construction_. **/
export class ProjectContextPreparedPythonScenario {
	private readonly _map_cache: SourceFileMapCache;
	private readonly _empty_ast: LintSourceRecordData["normalized_ast"];

	/** Responsibilities: _scenario dependency initialization_. **/
	public constructor(map_cache: SourceFileMapCache) {
		this._map_cache = map_cache;
		const ast_model = new AstModel("python");
		this._empty_ast = ast_model.empty_ast_file();
	}

	/** Responsibilities: _Python coding issue variants_. **/
	public ast(
		coding_issues: LintSourceRecordData["normalized_ast"]["source"]["coding_issues"],
	): LintSourceRecordData["normalized_ast"] {
		return {
			...this._empty_ast,
			source: { ...this._empty_ast.source, coding_issues },
		};
	}

	/** Responsibilities: _Python source record construction_. **/
	public inputs(normalized_ast: LintSourceRecordData["normalized_ast"]): {
		source_record: LintSourceRecordData;
		source_ast: SourceFileAst;
		source_io: InMemoryProjectSourceIO;
	} {
		const source_text = "this is not Python syntax";
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create("prepared.py", source_text);
		const source_file = ast_file.source_file_node();
		const traversal = new TypeScriptAstTraversal(source_file, ast_file_fixture.module_dependencies());
		const source_resolver = this._map_cache.for_map(new Map());
		const source_record: LintSourceRecordData = {
			absolute_path: resolve("prepared.py"),
			relative_path: "prepared.py",
			file_name: new LintFileName("prepared.py"),
			text: source_text,
			normalized_ast: normalized_ast,
			language: PYTHON_LANGUAGE,
			typescript_ast: ast_file,
			source_resolver,
			traversal,
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Replay,
				new Map(),
			),
		};
		const source_ast = new SourceFileAst({
			file: "prepared.py",
			text: source_text,
			normalized_ast,
			source_file: source_file,
			source_resolver,
			traversal,
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Unavailable,
				new Map(),
			),
		});
		return { source_record, source_ast, source_io: new InMemoryProjectSourceIO(new Map(), new NodePathAdapter()) };
	}
}
