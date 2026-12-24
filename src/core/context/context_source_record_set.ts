import { TYPESCRIPT_LANGUAGE } from "src/constants";
import { NODE_ENV_VARIABLE } from "src/core/constants";
import { ContextSourceRecordCachePolicy } from "src/core/context/context_source_record_cache_policy";
import { LintFileName } from "src/core/context/lint_file_name";
import type {
	ContextSourceRecordSetContract,
	ContextSourceRecordSetOptions,
	PythonSourceRecordOptions,
} from "src/core/context/types";
import { TypeScriptAstContext } from "src/core/lint-analysis/type_script_ast_context";
import { TypeScriptPrecomputedRuleResults } from "src/core/project-context/type_script_precomputed_rule_results";
import type { SourceFileMapResolverCacheContract } from "src/core/project-source/types";
import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import { Syntax } from "src/parser/analysis/syntax";
import type { LintFileNameContract } from "src/project_protocols";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type {
	ContextSourceRecordOptions,
	ContextSourceRecordsOptions,
	LintSourceRecordData,
	TypeScriptAstCreation,
	TypeScriptAstCreationOptions,
} from "src/source_types";
import type { NormalizedAstFile } from "src/types";
import type { LintRunStatistics } from "src/types";
import { TypeScriptPrecomputedRuleResultsMode } from "src/typescript_analysis_protocols";
import type { TypeScriptAstFileContract } from "src/typescript_runtime_protocols";

/** Responsibilities: _source language classification_, _source record construction_. **/
export class ContextSourceRecordSet implements ContextSourceRecordSetContract {
	private readonly _options: ContextSourceRecordSetOptions;
	private readonly _cache_policy: ContextSourceRecordCachePolicy;
	private readonly _map_cache: SourceFileMapResolverCacheContract;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;

	/** Responsibilities: _retrieval source text file_. **/
	private source_text(texts: ReadonlyMap<string, string>, text_source_path: string): string {
		const text = texts.get(text_source_path);
		if (text === undefined) {
			return "";
		}
		return text;
	}

	/** Responsibilities: _creation reuse TypeScript AST_. **/
	private create_typescript_ast(options: TypeScriptAstCreationOptions): TypeScriptAstCreation {
		const ast_context = new TypeScriptAstContext({
			project_root: options.project_root,
			path_adapter: this._options.project_context_adapters.node_path_adapter,
			source_io: options.source_io,
			source_files: options.source_files,
			map_cache: this._map_cache,
			syntax: new Syntax(this._type_nodes),
			registry_constructor: this._options.registry_constructor,
			ast_adapters: this._options.project_context_adapters.typescript_ast_adapters,
			traversal_adapter: this._options.traversal_adapter,
		});
		const ast_options = ast_context.timed_options(options.file, options.text, options.stage_timer);
		const traversal = ast_options.source.traversal;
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
	private python_source_record(request: PythonSourceRecordOptions): LintSourceRecordData {
		const { options, relative_path, file_name, python_ast } = request;
		const ast_creation = this.create_typescript_ast({
			file: options.file,
			text: "",
			source_files: new Map(),
			project_root: options.repo_root,
			stage_timer: options.stage_timer,
			source_io: options.source_io,
		});
		return {
			absolute_path: options.file,
			relative_path,
			file_name,
			text: options.text,
			normalized_ast: python_ast,
			language: "python",
			typescript_ast: ast_creation.ast_file,
			source_resolver: this._map_cache.for_map(new Map()),
			traversal: ast_creation.traversal,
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
		const relative_path = this._path_adapter.relative(options.repo_root, options.file).split("\\").join("/");
		const file_name = new LintFileName(relative_path);
		if (this._cache_policy.typescript(options.file)) {
			return this.typescript_record(options, relative_path, file_name);
		}
		return this.python_source_record({
			options,
			relative_path,
			file_name,
			python_ast: this.python_ast_argument(options.file, options.python_file_asts),
		});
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
	public constructor(options: ContextSourceRecordSetOptions) {
		const node_process_adapter = options.node_runtime_adapter;
		this._options = options;
		const environment = node_process_adapter.environment();
		this._cache_policy = new ContextSourceRecordCachePolicy(
			options.analysis_identity,
			options.file_io,
			[".ts", ".tsx", ".mts", ".cts"],
			environment[NODE_ENV_VARIABLE] !== "test",
			options.project_context_adapters,
		);
		this._map_cache = options.map_cache;
		this._path_adapter = options.project_context_adapters.node_path_adapter;
		this._type_nodes = options.type_node_adapter;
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
		const typescript_asts = cache.cached_asts(options.files, options.stage_timer);
		const records = options.stage_timer.measure("startup.project-context.source-records.record-construction", () =>
			this.normalized_records(options, typescript_asts),
		);
		return cache.write(options.files, records, typescript_asts, options.stage_timer);
	}

	/** Responsibilities: _summary source reading parser_. **/
	public statistics(files: readonly string[], typescript_parses: number): LintRunStatistics {
		return {
			source_reads: files.length,
			typescript_parses,
			python_parses: files.filter((file) => file.endsWith(".py")).length,
			source_records: files.length,
		};
	}
}
