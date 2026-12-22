import {
	NORMALIZED_AST_CACHE_KEY,
	TYPESCRIPT_FUNCTIONS_STAGE,
	TYPESCRIPT_METADATA_STAGE_PREFIX,
	TYPESCRIPT_SOURCE_FILE_MISSING_NAME_ERROR,
} from "src/constants";
import type { AstClassNode, NormalizedAstFile } from "src/types";
import type ts from "typescript";

import { TypeScriptModuleExportsContext } from "src/focused/module-resolution/exports/type_script_module_exports_context";
import { CallableNodes } from "src/model/ast/callables/callable_nodes";
import { TypeScriptCallableData } from "src/model/ast/callables/type_script_callable_data";
import { TypeScriptClassNodes } from "src/model/ast/declarations/type_script_class_nodes";
import { TypeScriptAstFileMetadata } from "src/model/ast/metadata/type_script_ast_file_metadata";
import type { TypeScriptAstOptions } from "src/model/types";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { AstCallableNode } from "src/types";
import type { TypeScriptClassNodesContract } from "src/typescript_analysis_protocols";
import type { TypeScriptAstFileContract } from "src/typescript_runtime_protocols";

/** Responsibilities: _AST syntax tree_, _node hierarchy_. **/

export class TypeScriptAstFile implements TypeScriptAstFileContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _metadata: TypeScriptAstFileMetadata;
	private readonly _class_nodes: TypeScriptClassNodesContract;
	private readonly _normalized_cache: Map<string, NormalizedAstFile>;
	private readonly _stage_timer: LintStageTimerContract;

	/** Responsibilities: _initialization source text parser_. **/
	public constructor(file: string, text: string, options: TypeScriptAstOptions) {
		const source = options.source;
		const analysis_services = options.analysis_services;
		const project_root = source.project_root;
		const source_file = source.source_file;
		if (source_file.fileName !== file) {
			throw new Error("TypeScript AST options must identify the requested source file.");
		}
		if (source_file.text !== text) {
			throw new Error("TypeScript AST options must use the requested source text.");
		}
		const stage_timer = source.stage_timer;
		const source_resolver = source.source_resolver;
		const source_io = source.source_io;
		const traversal = stage_timer.measure(
			"startup.project-context.source-records.record-construction.traversal",
			() => source.traversal,
		);
		this._source_file = source_file;
		const module_exports_context = new TypeScriptModuleExportsContext({
			project_root,
			source_files: source_resolver,
			filesystem_fallback: false,
			source_io,
			path_adapter: source.path_adapter,
			typescript: options.ast_adapters.typescript,
		});
		const module_resolver = module_exports_context.module_exports();
		const callable_data = new TypeScriptCallableData({
			source_file,
			source_resolver,
			module_resolver,
			statement_sloc: analysis_services.statement_sloc,
			syntax: analysis_services.syntax,
			ast_adapters: options.ast_adapters,
		});
		const callable_nodes = new CallableNodes(
			callable_data,
			source_file,
			options.ast_adapters.declarations.callables,
			options.ast_adapters.declarations.members,
			options.ast_adapters.compiler.modifiers,
		);
		this._class_nodes = new TypeScriptClassNodes(
			source_file,
			callable_nodes,
			traversal,
			analysis_services.registry_constructor,
			options.ast_adapters,
		);
		this._metadata = new TypeScriptAstFileMetadata(options, callable_nodes, this._class_nodes);
		this._normalized_cache = new Map<string, NormalizedAstFile>();
		this._stage_timer = stage_timer;
	}

	/** Responsibilities: _source TypeScript AST access_. **/
	public source_file_node(): ts.SourceFile {
		if (this._source_file.fileName.length === 0) {
			throw new Error(TYPESCRIPT_SOURCE_FILE_MISSING_NAME_ERROR);
		}
		return this._source_file.getSourceFile();
	}

	/** Responsibilities: _class metadata ordering_. **/
	public classes(): AstClassNode[] {
		const classes = this._class_nodes.declaration_nodes();
		classes.sort((left, right) => left.identity.start - right.identity.start);
		return classes;
	}

	/** Responsibilities: _timed callable metadata_. **/
	public functions(): AstCallableNode[] {
		const functions = this._stage_timer.measure(TYPESCRIPT_FUNCTIONS_STAGE, () => this._metadata.functions());
		functions.sort((left, right) => left.identity.start - right.identity.start);
		return functions;
	}

	/** Responsibilities: _construction normalization AST file_. **/
	public normalized(): NormalizedAstFile {
		const cached = this._normalized_cache.get(NORMALIZED_AST_CACHE_KEY);
		if (cached !== undefined) {
			return cached;
		}
		const normalized = this._stage_timer.measure(TYPESCRIPT_METADATA_STAGE_PREFIX, () =>
			this._metadata.normalized_ast(this._stage_timer),
		);
		this._normalized_cache.set(NORMALIZED_AST_CACHE_KEY, normalized);
		return normalized;
	}

	/** Responsibilities: _AST reference cache_. **/
	public reference_normalization(cached: NormalizedAstFile): NormalizedAstFile {
		this._normalized_cache.set(NORMALIZED_AST_CACHE_KEY, cached);
		return cached;
	}
}
