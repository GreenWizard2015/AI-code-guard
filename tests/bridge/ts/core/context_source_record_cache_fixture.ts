import { LintFileName } from "src/core/context/lint_file_name";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { TypeScriptPrecomputedRuleResults } from "src/core/project-context/type_script_precomputed_rule_results";
import type { SourceFileMapResolverCacheContract } from "src/core/project-source/types";
import { NodeFileIO } from "src/io/node_file_io";
import { LintStageTimer } from "src/lint_stage_timer";
import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import { ProjectAnalysisIdentity } from "src/project_analysis_identity";
import type { LintSourceRecordData } from "src/source_types";
import { TypeScriptPrecomputedRuleResultsMode } from "src/typescript_analysis_protocols";
import type { ContextSourceRecordCacheFixtureData } from "tests/bridge/ts/core/types";
import { PROJECT_ROOT } from "tests/core/constants";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

/** Responsibilities: _cache source fixture construction_, _project configuration setup_. **/
export class ContextSourceRecordCacheFixture {
	private readonly _map_cache: SourceFileMapResolverCacheContract;

	/** Responsibilities: _source cache setup_. **/
	public constructor(map_cache: SourceFileMapResolverCacheContract) {
		this._map_cache = map_cache;
	}

	/** Responsibilities: _source cache fixture inputs_. **/
	public create(root: string, source_text: string): ContextSourceRecordCacheFixtureData {
		const source_file = `${root}/caller.ts`;
		const files = [source_file];
		const texts = new Map([[source_file, source_text]]);
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = new TypeScriptAstFile(
			source_file,
			source_text,
			ast_file_fixture.options(source_file, source_text),
		);
		const traversal = new TypeScriptAstTraversal(ast_file.source_file_node(), ast_file_fixture.module_dependencies());
		const record: LintSourceRecordData = {
			absolute_path: source_file,
			relative_path: "caller.ts",
			file_name: new LintFileName("caller.ts"),
			text: source_text,
			normalized_ast: ast_file.normalized(),
			language: "typescript" as const,
			typescript_ast: ast_file,
			source_resolver: this._map_cache.for_map(new Map()),
			traversal,
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Replay,
				new Map(),
			),
		};
		const options = {
			repo_root: root,
			project_files: files,
			texts,
			enabled: true,
			analysis_identity: new ProjectAnalysisIdentity(
				new NodeFileIO(process.cwd()),
				new NodeCryptoAdapter(),
				new NodePathAdapter(),
				PROJECT_ROOT,
			),
		};
		return { options, files, texts, records: [record], timer: new LintStageTimer() };
	}
}
