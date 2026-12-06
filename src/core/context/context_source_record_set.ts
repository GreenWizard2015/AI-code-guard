import { relative } from "node:path";
import { TYPESCRIPT_LANGUAGE } from "src/constants";
import { NODE_ENV_VARIABLE } from "src/core/constants";
import { ContextSourceRecordCachePolicy } from "src/core/context/context_source_record_cache_policy";
import { LintFileName } from "src/core/context/lint_file_name";
import { TypeScriptPrecomputedRuleResults } from "src/core/project-context/type_script_precomputed_rule_results";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import type { SourceFileMapResolverCacheContract } from "src/core/project-source/types";
import type { LintFileNameContract } from "src/core/support/protocols";
import type { IOContract } from "src/io/protocols";
import type { NormalizedAstFile } from "src/model/ast/normalized_ast_types";
import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import type { ProjectAnalysisIdentityContract } from "src/runtime_protocols";
import type {
	ContextSourceRecordOptions,
	ContextSourceRecordsOptions,
	LintSourceRecordData,
	TypeScriptAstCreation,
	TypeScriptAstCreationOptions,
} from "src/source_types";
import type { LintRunStatistics } from "src/types";
import { TypeScriptPrecomputedRuleResultsMode } from "src/typescript_analysis_protocols";
import type { TypeScriptAstFileContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _source language classification_, _source record construction_. **/
export class ContextSourceRecordSet {
	private readonly _cache_policy: ContextSourceRecordCachePolicy;
	private readonly _map_cache: SourceFileMapResolverCacheContract;

	/** Responsibilities: _retrieval source text file_. **/
	private source_text(texts: ReadonlyMap<string, string>, text_source_path: string): string {
		const text = texts.get(text_source_path);
		if (text === undefined) {
			return "";
		}
		return text;
	}

	/** Responsibilities: _selection TypeScript parser mode_. **/
	private script_kind(file: string): ts.ScriptKind {
		if (file.endsWith(".tsx")) {
			return ts.ScriptKind.TSX;
		}
		return ts.ScriptKind.TS;
	}

	/** Responsibilities: _creation reuse TypeScript AST_. **/
	private create_typescript_ast(options: TypeScriptAstCreationOptions): TypeScriptAstCreation {
		let source_file = options.source_files.get(options.file);
		if (source_file === undefined) {
			source_file = ts.createSourceFile(
				options.file,
				options.text,
				ts.ScriptTarget.Latest,
				true,
				this.script_kind(options.file),
			);
		}
		const traversal = new TypeScriptAstTraversal(source_file);
		const ast_options = {
			source_file,
			traversal,
			source_resolver: this._map_cache.for_map(options.source_files),
			source_io: options.source_io,
			project_root: options.project_root,
			stage_timer: options.stage_timer,
		};
		const ast_file = new TypeScriptAstFile(options.file, options.text, ast_options);
		return { ast_file, traversal };
	}

	/** Responsibilities: _retrieval normalization Python AST_. **/
	private python_ast_for(
		python_file_asts: ReadonlyMap<string, NormalizedAstFile>,
		ast_source_path: string,
	): NormalizedAstFile {
		const ast = python_file_asts.get(ast_source_path);
		if (ast === undefined) {
			throw new Error(`Python AST is missing for ${ast_source_path}.`);
		}
		return ast;
	}

	/** Responsibilities: _validation retrieval Python AST_. **/
	private python_ast_argument(
		requested_python_path: string,
		python_file_asts: ReadonlyMap<string, NormalizedAstFile>,
	): NormalizedAstFile {
		if (this._cache_policy.typescript(requested_python_path)) {
			throw new Error(`Python AST was requested for TypeScript file ${requested_python_path}.`);
		}
		return this.python_ast_for(python_file_asts, requested_python_path);
	}

	/** Responsibilities: _construction Python lint source_. **/
	private python_source_record(
		python_source_path: string,
		relative_path: string,
		file_name: LintFileNameContract,
		text: string,
		python_ast: NormalizedAstFile,
	): LintSourceRecordData {
		const typescript_ast = new TypeScriptAstFile(python_source_path, "");
		const traversal = new TypeScriptAstTraversal(typescript_ast.source_file_node());
		return {
			absolute_path: python_source_path,
			relative_path,
			file_name,
			text,
			normalized_ast: python_ast,
			language: "python",
			typescript_ast,
			source_resolver: this._map_cache.for_map(new Map()),
			traversal,
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Unavailable,
				new Map(),
			),
		};
	}

	/** Responsibilities: _cached TypeScript AST normalization_. **/
	private normalized_typescript_ast(
		ast_file: TypeScriptAstFileContract,
		typescript_asts: ReadonlyMap<string, NormalizedAstFile>,
		file: string,
	): NormalizedAstFile {
		const cached_ast = typescript_asts.get(file);
		if (cached_ast === undefined) {
			return ast_file.normalized();
		}
		return ast_file.reference_normalization(cached_ast);
	}

	/** Responsibilities: _construction TypeScript lint source_. **/
	private typescript_record(
		options: ContextSourceRecordOptions,
		relative_path: string,
		file_name: LintFileNameContract,
	): LintSourceRecordData {
		const typescript_creation = this.create_typescript_ast({
			file: options.file,
			text: options.text,
			source_files: options.source_files,
			project_root: options.repo_root,
			stage_timer: options.stage_timer,
			source_io: options.source_io,
		});
		const { typescript_asts, file } = options;
		const normalized_ast = this.normalized_typescript_ast(typescript_creation.ast_file, typescript_asts, file);
		return {
			absolute_path: options.file,
			relative_path,
			file_name,
			text: options.text,
			normalized_ast,
			language: TYPESCRIPT_LANGUAGE,
			typescript_ast: typescript_creation.ast_file,
			source_resolver: this._map_cache.for_map(options.source_files),
			traversal: typescript_creation.traversal,
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Unavailable,
				new Map(),
			),
		};
	}

	/** Responsibilities: _normalization source path construction_. **/
	private source_record(options: ContextSourceRecordOptions): LintSourceRecordData {
		const relative_path = relative(options.repo_root, options.file).split("\\").join("/");
		const file_name = new LintFileName(relative_path);
		if (this._cache_policy.typescript(options.file)) {
			return this.typescript_record(options, relative_path, file_name);
		}
		return this.python_source_record(
			options.file,
			relative_path,
			file_name,
			options.text,
			this.python_ast_argument(options.file, options.python_file_asts),
		);
	}

	/** Responsibilities: _source record normalization_. **/
	private normalized_records(
		options: ContextSourceRecordsOptions,
		typescript_asts: ReadonlyMap<string, NormalizedAstFile>,
	): LintSourceRecordData[] {
		return options.files.map((file) =>
			this.source_record({
				repo_root: options.repo_root,
				file,
				text: this.source_text(options.texts, file),
				source_files: options.source_files,
				python_file_asts: options.python_file_asts,
				typescript_asts,
				stage_timer: options.stage_timer,
				source_io: options.source_io,
			}),
		);
	}

	/** Responsibilities: _project cache identity ownership_. **/
	public constructor(analysis_identity: ProjectAnalysisIdentityContract, file_io: IOContract) {
		this._cache_policy = new ContextSourceRecordCachePolicy(
			analysis_identity,
			file_io,
			[".ts", ".tsx", ".mts", ".cts"],
			process.env[NODE_ENV_VARIABLE] !== "test",
		);
		this._map_cache = new SourceFileMapCache();
	}

	/** Responsibilities: _construction source records requested_. **/
	public source_records(options: ContextSourceRecordsOptions): LintSourceRecordData[] {
		const cache = options.stage_timer.measure("startup.project-context.source-records.cache-initialize", () => {
			return this._cache_policy.for_project({
				repo_root: options.repo_root,
				project_files: options.project_files,
				files: options.files,
				texts: options.texts,
				virtual_project: options.virtual_project,
				source_io: options.source_io,
			});
		});
		options.stage_timer.measure("startup.project-context.source-records.cache-clean", () => cache.clean());
		const typescript_asts = cache.cached_asts(options.files, options.texts, options.stage_timer);
		const records = options.stage_timer.measure("startup.project-context.source-records.record-construction", () =>
			this.normalized_records(options, typescript_asts),
		);
		return cache.write(options.files, options.texts, records, typescript_asts, options.stage_timer);
	}

	/** Responsibilities: _summary source reading parser_. **/
	public statistics(files: readonly string[], source_files: ReadonlyMap<string, ts.SourceFile>): LintRunStatistics {
		return {
			source_reads: files.length,
			typescript_parses: source_files.size,
			python_parses: files.filter((file) => file.endsWith(".py")).length,
			source_records: files.length,
		};
	}
}
