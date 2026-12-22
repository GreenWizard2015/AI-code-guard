import { join } from "node:path";
import { LintFileName } from "src/core/context/lint_file_name";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { TypeScriptPrecomputedRuleResults } from "src/core/project-context/type_script_precomputed_rule_results";
import type { SourceFileMapResolverCacheContract } from "src/core/project-source/types";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import { ViolationValue } from "src/model/violation_value";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import type { LintSourceRecordData } from "src/source_types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import { TypeScriptPrecomputedRuleResultsMode } from "src/typescript_analysis_protocols";
import { AstDiskCacheFixture } from "tests/bridge/ts/core/ast-disk-cache-fixture";
import type { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { FileAnalysisCacheWorkspace } from "tests/bridge/ts/runner/orchestration/runtime/file-analysis-cache-workspace";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

/** Responsibilities: _cache fixture preparation_, _cache record setup_. **/
export class CacheFixtureBuilder {
	private readonly _map_cache: SourceFileMapResolverCacheContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _fixture project writing_. **/
	private write_project(ast_project: AstDiskCacheFixture, file: string, text: string, config_file: string): void {
		ast_project.write(file, text);
		ast_project.write(config_file, '{"compilerOptions":{"baseUrl":"."}}\n');
	}

	/** Responsibilities: _fixture diagnostic_. **/
	private diagnostic(): ViolationValue {
		return new ViolationValue({
			file: "module.ts",
			line: 1,
			message: "message",
			hint: "hint",
			rule_id: "rule",
			scope_category: "file",
		});
	}

	/** Responsibilities: _cache fixture setup_. **/
	public constructor(map_cache: SourceFileMapResolverCacheContract, typescript: TypeScriptModuleAdapterDependencies) {
		this._map_cache = map_cache;
		this._typescript = typescript;
	}

	/** Responsibilities: _cache fixture construction_. **/
	public create(file_io: InMemoryFileIO): FileAnalysisCacheWorkspace {
		const crypto_adapter = new NodeCryptoAdapter();
		const unique_token_adapter = crypto_adapter;
		const path_adapter = new NodePathAdapter();
		const ast_project = new AstDiskCacheFixture(
			file_io,
			crypto_adapter,
			path_adapter,
			unique_token_adapter,
			"file-analysis-cache",
		);
		const file = join(ast_project._root, "module.ts");
		const text = "export const value = 1;\n";
		const config_file = join(ast_project._root, "tsconfig.json");
		this.write_project(ast_project, file, text, config_file);
		const source_texts = new Map([
			[file, text],
			[config_file, '{"compilerOptions":{"baseUrl":"."}}\n'],
		]);
		const source_io = new InMemoryProjectSourceIO(source_texts, new NodePathAdapter());
		const record = this.source_record(file, text);
		const violation = this.diagnostic();
		return new FileAnalysisCacheWorkspace(
			ast_project._root,
			ast_project._file_io,
			ast_project._identity,
			ast_project._crypto_adapter,
			ast_project._unique_token_adapter,
			ast_project._path_adapter,
			source_texts,
			source_io,
			record,
			violation,
			this._typescript,
		);
	}

	/** Responsibilities: _fixture source record_. **/
	public source_record(file: string, text: string): LintSourceRecordData {
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_options = ast_file_fixture.options(file, text);
		const ast_file = new TypeScriptAstFile(file, text, ast_options);
		const traversal = new TypeScriptAstTraversal(ast_file.source_file_node(), ast_file_fixture.module_dependencies());
		return {
			absolute_path: file,
			relative_path: "module.ts",
			file_name: new LintFileName("module.ts"),
			text,
			normalized_ast: ast_file.normalized(),
			language: "typescript",
			typescript_ast: ast_file,
			source_resolver: this._map_cache.for_map(new Map()),
			traversal,
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Replay,
				new Map(),
			),
		};
	}
}
