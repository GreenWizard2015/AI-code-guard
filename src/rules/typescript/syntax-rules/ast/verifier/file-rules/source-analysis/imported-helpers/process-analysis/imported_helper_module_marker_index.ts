import { ImportedHelperModuleMetadataIndex } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/imported_helper_module_metadata_index";
import { ImportedHelperSourceIndex } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/imported_helper_source_index";
import type {
	ImportedHelperModuleMarkersRequest,
	ImportedHelperSourceRequest,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/types";
import type { ImportedHelperModuleMetadataRequest } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/types";
import type {
	ImportedHelperSource,
	ProcessAnalysisResultContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import { FoundCallbackValue as FoundProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import { FoundCallbackValue as MissingProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import type { TestIntegrationPathSyntaxContract } from "src/shared_services_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _source integration marker lookup_, _helper process classification_. **/
export class ImportedHelperModuleMarkerIndex {
	private readonly _source_file: ts.SourceFile;
	private readonly _source_path: string;
	private readonly _source_resolver: ImportedHelperSourceIndex;
	private readonly _metadata_index: ImportedHelperModuleMetadataIndex;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _path_syntax: TestIntegrationPathSyntaxContract;

	/** Responsibilities: _one import marker query_. **/
	private import_marked(module_specifier: string): boolean {
		const imported = this._source_resolver.resolve(this._source_path, module_specifier);
		return imported.visit(
			() => false,
			(resolved) => {
				if (!this._source_resolver.test_helper_path(resolved.path)) {
					return false;
				}
				const request: ImportedHelperModuleMarkersRequest = {
					source: resolved.source,
					source_path: resolved.path,
					visited: new Set(),
				};
				return this.module_markers(request).length > 0;
			},
		);
	}

	/** Responsibilities: _imported test-helper source lookup_. **/
	private imported_helpers(source_path: string, specifiers: readonly string[]): ImportedHelperSource[] {
		const imported_helpers: ImportedHelperSource[] = [];
		for (const module_specifier of specifiers) {
			const imported = this._source_resolver.resolve(source_path, module_specifier);
			imported.visit(
				() => undefined,
				(resolved) => {
					if (this._source_resolver.test_helper_path(resolved.path)) {
						imported_helpers.push(resolved);
					}
				},
			);
		}
		return imported_helpers;
	}

	/** Responsibilities: _depth-first helper import scheduling_. **/
	private append_pending_helpers(
		pending: ImportedHelperSource[],
		imported_helpers: readonly ImportedHelperSource[],
	): void {
		for (let index = imported_helpers.length - 1; index >= 0; index -= 1) {
			const imported_helper = imported_helpers[index];
			if (imported_helper !== undefined) {
				pending.push(imported_helper);
			}
		}
	}

	/** Responsibilities: _module marker expansion_. **/
	private append_module_markers(
		current: ImportedHelperSource,
		pending: ImportedHelperSource[],
		markers: string[],
	): void {
		const metadata_request: ImportedHelperModuleMetadataRequest = {
			source: current.source,
			source_path: current.path,
		};
		const metadata = this._metadata_index.metadata(metadata_request);
		markers.push(...metadata.direct_markers);
		const helpers = this.imported_helpers(current.path, metadata.import_specifiers);
		this.append_pending_helpers(pending, helpers);
	}

	/** Responsibilities: _module marker resolution_. **/
	private module_markers(request: ImportedHelperModuleMarkersRequest): string[] {
		const pending: ImportedHelperSource[] = [{ path: request.source_path, source: request.source }];
		const visited = new Set(request.visited);
		const markers: string[] = [];
		while (pending.length > 0) {
			const current = pending.pop();
			if (current === undefined || visited.has(current.path)) {
				continue;
			}
			visited.add(current.path);
			this.append_module_markers(current, pending, markers);
		}
		return [...new Set(markers)];
	}

	/** Responsibilities: _marker index initialization_. **/
	public constructor(
		source_file: ts.SourceFile,
		source_path: string,
		source_files: ReadonlyMap<string, ts.SourceFile>,
		path_syntax: TestIntegrationPathSyntaxContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._source_file = source_file;
		this._source_path = source_path;
		this._source_resolver = new ImportedHelperSourceIndex(source_files);
		this._metadata_index = new ImportedHelperModuleMetadataIndex(source_files, path_syntax, ast_adapters);
		this._typescript = ast_adapters.typescript;
		this._path_syntax = path_syntax;
	}

	/** Responsibilities: _file integration dependency markers_. **/
	public file_imported(): boolean {
		for (const statement of this._source_file.statements) {
			const imported = this._typescript.module_analysis.string_specifier_import(statement).visit(
				(import_declaration) => this.import_marked(import_declaration.module_specifier().text),
				() => false,
			);
			if (imported) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _helper process requirement_. **/
	public helper_requires_process(request: ImportedHelperSourceRequest): boolean {
		const static_markers = request.source.statements.some((statement) =>
			this._typescript.module_analysis.string_specifier_import(statement).visit(
				(import_declaration) =>
					this._path_syntax.integration_import_present([import_declaration.module_specifier().text]),
				() => false,
			),
		);
		if (static_markers) {
			return false;
		}
		return this._metadata_index
			.builtin_specifiers(request.source)
			.some((specifier) => this._path_syntax.integration_import_present([specifier]));
	}

	/** Responsibilities: _first integration marker_. **/
	public first_marker(source: ImportedHelperSource): ProcessAnalysisResultContract<string> {
		const markers = this.module_markers({ source: source.source, source_path: source.path, visited: new Set() });
		for (const marker of markers) {
			return new FoundProcessAnalysisResult(marker);
		}
		return new MissingProcessAnalysisResult();
	}

	/** Responsibilities: _test helper import resolution_. **/
	public imported_test_helper(statement: ts.Statement): ProcessAnalysisResultContract<ImportedHelperSource> {
		return this._typescript.module_analysis.string_specifier_import(statement).visit(
			(import_declaration) => {
				const imported = this._source_resolver.resolve(this._source_path, import_declaration.module_specifier().text);
				return imported.visit(
					() => new MissingProcessAnalysisResult(),
					(source) => {
						if (!this._source_resolver.test_helper_path(source.path)) {
							return new MissingProcessAnalysisResult();
						}
						return new FoundProcessAnalysisResult(source);
					},
				);
			},
			() => new MissingProcessAnalysisResult(),
		);
	}
}
