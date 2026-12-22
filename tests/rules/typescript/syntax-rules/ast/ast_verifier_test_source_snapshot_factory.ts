import { resolve } from "node:path";
import { TYPESCRIPT_LANGUAGE } from "src/constants";
import { LintFileName } from "src/core/context/lint_file_name";
import { TypeScriptPrecomputedRuleResults } from "src/core/project-context/type_script_precomputed_rule_results";
import type { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import type { LintSourceRecordData } from "src/source_types";
import { TypeScriptPrecomputedRuleResultsMode } from "src/typescript_analysis_protocols";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";
import type { ASTVerifierTestSourceSnapshot } from "tests/rules/typescript/syntax-rules/ast/types";
import type ts from "typescript";

/** Responsibilities: _AST source fixture construction_, _test source snapshots_. **/
export class ASTVerifierTestSourceSnapshotFactory {
	/** Responsibilities: _AST fixture snapshot creation_. **/
	public create(source_file: ts.SourceFile, map_cache: SourceFileMapCache): ASTVerifierTestSourceSnapshot {
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_options = ast_file_fixture.options(source_file.fileName, source_file.text);
		const ast_file = new TypeScriptAstFile(source_file.fileName, source_file.text, ast_options);
		const prepared_source_file = ast_file.source_file_node();
		const traversal = new TypeScriptAstTraversal(prepared_source_file, ast_file_fixture.module_dependencies());
		const source_record: LintSourceRecordData = {
			absolute_path: resolve(prepared_source_file.fileName),
			relative_path: prepared_source_file.fileName,
			file_name: new LintFileName(prepared_source_file.fileName),
			text: prepared_source_file.text,
			normalized_ast: ast_file.normalized(),
			language: TYPESCRIPT_LANGUAGE,
			typescript_ast: ast_file,
			source_resolver: map_cache.for_map(new Map()),
			traversal,
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Unavailable,
				new Map(),
			),
		};
		return {
			ast_file,
			map_cache,
			source_file: prepared_source_file,
			source_record,
			traversal,
		};
	}
}
