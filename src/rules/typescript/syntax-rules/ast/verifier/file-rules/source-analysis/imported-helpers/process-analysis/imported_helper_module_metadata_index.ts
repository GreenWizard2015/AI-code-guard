import {
	GET_BUILTIN_MODULE_METHOD,
	PROJECT_MARKER_CACHES,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/constants";
import { TypeScriptIntegrationImportScanner } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/integration-imports/type_script_integration_import_scanner";
import type {
	ImportedHelperModuleMetadata,
	ImportedHelperModuleMetadataRequest,
	ImportedHelperProjectMarkerCache,
	ImportedHelperSourceRequest,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/types";
import type { TestIntegrationPathSyntaxContract } from "src/shared_services_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleSpecifierVisitorContract } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _project helper metadata cache_, _builtin marker discovery_. **/
export class ImportedHelperModuleMetadataIndex implements TypeScriptModuleSpecifierVisitorContract<void> {
	private readonly _path_syntax: TestIntegrationPathSyntaxContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _builtin_specifiers: string[];
	private readonly _project_cache: ImportedHelperProjectMarkerCache;

	/** Responsibilities: _direct helper marker collection_. **/
	private direct_markers(request: ImportedHelperSourceRequest): string[] {
		const import_scanner = new TypeScriptIntegrationImportScanner(
			request.source,
			this._path_syntax,
			this._ast_adapters,
		);
		const imports = import_scanner.runtime_imports();
		imports.push(...this.builtin_specifiers(request.source));
		return imports.filter((specifier) => this._path_syntax.integration_import_present([specifier]));
	}

	/** Responsibilities: _helper module import indexing_. **/
	private import_specifiers(module_source: ts.SourceFile): string[] {
		const import_specifiers: string[] = [];
		for (const statement of module_source.statements) {
			this._typescript.module_analysis.string_specifier_import(statement).visit(
				(import_declaration) => import_specifiers.push(import_declaration.module_specifier().text),
				() => {
					// Non-import statements do not contribute a module specifier.
				},
			);
		}
		return import_specifiers;
	}

	/** Responsibilities: _module metadata cache initialization_. **/
	public constructor(
		source_files: ReadonlyMap<string, ts.SourceFile>,
		path_syntax: TestIntegrationPathSyntaxContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		let project_cache = PROJECT_MARKER_CACHES.get(source_files);
		if (project_cache === undefined) {
			project_cache = { metadata_by_path: new Map() };
			PROJECT_MARKER_CACHES.set(source_files, project_cache);
		}
		this._project_cache = project_cache;
		this._path_syntax = path_syntax;
		this._ast_adapters = ast_adapters;
		this._typescript = ast_adapters.typescript;
		this._builtin_specifiers = [];
	}

	/** Responsibilities: _builtin module specifier collection_. **/
	public builtin_specifiers(source_file: ts.SourceFile): string[] {
		this._builtin_specifiers.splice(0);
		const pending_nodes: ts.Node[] = [source_file];
		while (pending_nodes.length > 0) {
			const node = pending_nodes.pop();
			if (node === undefined) {
				continue;
			}
			this._typescript.module_analysis.builtin_module_specifier(node, GET_BUILTIN_MODULE_METHOD, this);
			const children: ts.Node[] = [];
			this._typescript.traversal.for_each_child(node, (child) => children.push(child));
			children.reverse();
			pending_nodes.push(...children);
		}
		return [...this._builtin_specifiers];
	}

	/** Responsibilities: _project helper metadata lookup_. **/
	public metadata(request: ImportedHelperModuleMetadataRequest): ImportedHelperModuleMetadata {
		const cached = this._project_cache.metadata_by_path.get(request.source_path);
		if (cached !== undefined) {
			return cached;
		}
		const metadata: ImportedHelperModuleMetadata = {
			direct_markers: this.direct_markers(request),
			import_specifiers: this.import_specifiers(request.source),
		};
		this._project_cache.metadata_by_path.set(request.source_path, metadata);
		return metadata;
	}

	/** Responsibilities: _missing builtin module specifier_. **/
	public not_found(): void {
		// A node without a builtin module specifier requires no collection action.
	}

	/** Responsibilities: _builtin marker collection_. **/
	public found(specifier: string): void {
		if (!this._path_syntax.integration_import_present([specifier])) {
			return;
		}
		if (!this._builtin_specifiers.includes(specifier)) {
			this._builtin_specifiers.push(specifier);
		}
	}
}
