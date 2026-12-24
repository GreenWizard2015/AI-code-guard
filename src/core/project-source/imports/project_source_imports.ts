import { spawn, spawnSync } from "node:child_process";
import { EMPTY_REQUIRE_ALIAS_NAMES } from "src/constants";
import { TYPESCRIPT_CACHE_OWNER } from "src/constants";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import type {
	ProjectSourceImportsOptions,
	PythonImportSpecifierExpansion,
	PythonImportSpecifierRequest,
	PythonSourceAstRequest,
} from "src/core/project-source/imports/types";
import { ProjectSourcePython } from "src/core/project-source/project_source_python";
import type { SourceFileMapResolverCacheContract } from "src/core/project-source/types";
import { NodePythonAstProcessLauncher } from "src/core/python-ast/node_python_ast_process_launcher";
import { PythonAstBridge } from "src/core/python-ast/python_ast_bridge";
import { PythonAstData } from "src/core/python-ast/python_ast_data";
import { LintStageTimer } from "src/lint_stage_timer";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptModuleResolutionContract } from "src/type_script_module_protocols";
import type { NormalizedAstFile } from "src/types";

import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { TypeScriptModuleExportsContext } from "src/focused/module-resolution/exports/type_script_module_exports_context";
import { TypeScriptProjectResolutionCache } from "src/focused/type_module_resolution/type_script_project_resolution_cache";
import { TypeScriptImportSpecifierCollector } from "src/parser/analysis/module-resolution/type_script_import_specifier_collector";
import type {
	ProjectSourceIOContract,
	ProjectSourceImportsContract,
	ProjectSourcePythonContract,
} from "src/source_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptWorkerSourceFileAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import type ts from "typescript";

/** Responsibilities: _project import specifier resolution_, _language-specific import expansion_. **/
export class ProjectSourceImports implements ProjectSourceImportsContract {
	private readonly _root: string;
	private readonly _reporting_root: string;
	private readonly python_extension = ".py";
	private readonly _project_source_python: ProjectSourcePythonContract;
	private readonly _typescript_resolvers: Map<string, TypeScriptModuleExportsContract>;
	private readonly _typescript_resolutions: Map<string, TypeScriptModuleResolutionContract>;
	private readonly _resolution_cache: TypeScriptProjectResolutionCache;
	private readonly _source_io: ProjectSourceIOContract;
	private readonly _map_cache: SourceFileMapResolverCacheContract;
	private readonly _empty_source_files: Map<string, ts.SourceFile>;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _source_file_adapter: TypeScriptWorkerSourceFileAdapterProtocol;

	/** Responsibilities: _TypeScript emitted module path_. **/
	private emitted_javascript_file(candidate: string): string {
		switch (this._path_adapter.extname(candidate)) {
			case ".ts":
				return candidate.replace(/\.ts$/u, ".js");
			case ".tsx":
				return candidate.replace(/\.tsx$/u, ".jsx");
			case ".mts":
				return candidate.replace(/\.mts$/u, ".mjs");
			case ".cts":
				return candidate.replace(/\.cts$/u, ".cjs");
			default:
				return "";
		}
	}

	/** Responsibilities: _TypeScript module resolver ownership_. **/
	private typescript_resolver(): TypeScriptModuleExportsContract {
		const cached = this._typescript_resolvers.get(this._root);
		if (cached !== undefined) {
			return cached;
		}
		const source_files = this._map_cache.for_map(this._empty_source_files);
		const resolver_context = new TypeScriptModuleExportsContext({
			project_root: this._root,
			source_files,
			filesystem_fallback: true,
			source_io: this._source_io,
			path_adapter: this._path_adapter,
			typescript: this._ast_adapters.typescript,
		});
		const resolver = resolver_context.module_exports();
		this._typescript_resolvers.set(this._root, resolver);
		return resolver;
	}

	/** Responsibilities: _TypeScript path mapping lookup_. **/
	private typescript_resolution(): TypeScriptModuleResolutionContract {
		const cached = this._typescript_resolutions.get(this._root);
		if (cached !== undefined) {
			return cached;
		}
		const resolution = this._resolution_cache.resolution(this._root, true);
		this._typescript_resolutions.set(this._root, resolution);
		return resolution;
	}

	/** Responsibilities: _available TypeScript output resolution_. **/
	private available_typescript_path(candidate: string): string {
		const candidate_extension = this._path_adapter.extname(candidate);
		if ([".js", ".mjs", ".cjs"].includes(candidate_extension)) {
			if (this._source_io.source_available(candidate)) {
				return candidate;
			}
		}
		const emitted_file = this.emitted_javascript_file(candidate);
		if (emitted_file.length > 0) {
			if (this._source_io.source_available(emitted_file)) {
				return emitted_file;
			}
		}
		return "";
	}

	/** Responsibilities: _Python import specifier collection_. **/
	private python_source_ast(request: PythonSourceAstRequest): NormalizedAstFile {
		const process_launcher = new NodePythonAstProcessLauncher(spawn, spawnSync);
		const crypto_adapter = new NodeCryptoAdapter();
		const python_ast_bridge = new PythonAstBridge({
			process_launcher,
			reporting_root: this._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
			path_adapter: this._path_adapter,
			crypto_adapter,
			unique_token_adapter: crypto_adapter,
		});
		const python_ast_options = python_ast_bridge.options(new LintStageTimer());
		const python_ast_parser = new PythonAstData(python_ast_options);
		const python_source = this._source_io.source_text(request.file.path);
		return python_ast_parser.source_ast(python_source);
	}

	/** Responsibilities: _Python import path expansion_. **/
	private append_specifiers(request: PythonImportSpecifierExpansion): void {
		for (const item of request.imports) {
			request.specifiers.push(
				...this._project_source_python
					.for_files(request.project_source_paths)
					.import_names({ importer: request.file.path, item }),
			);
		}
	}

	/** Responsibilities: _Python import specifier collection_. **/
	private python_import_specifiers(request: PythonImportSpecifierRequest): string[] {
		const ast = this.python_source_ast({ file: request.file });
		const specifiers: string[] = [];
		const python_imports = ast.source.python_imports;
		if (python_imports !== undefined) {
			this.append_specifiers({
				file: request.file,
				project_source_paths: request.project_source_paths,
				imports: python_imports,
				specifiers,
			});
		}
		return specifiers;
	}

	/** Responsibilities: _project import resolver initialization_. **/
	/** Responsibilities: _field initialization_. **/
	public constructor(options: ProjectSourceImportsOptions) {
		this._root = options.root;
		this._reporting_root = options.reporting_root;
		this._project_source_python = new ProjectSourcePython(options.root, options.import_index);
		this._typescript_resolvers = new Map<string, TypeScriptModuleExportsContract>();
		this._typescript_resolutions = new Map<string, TypeScriptModuleResolutionContract>();
		this._source_io = options.source_io;
		this._map_cache = options.map_cache;
		this._empty_source_files = new Map();
		this._resolution_cache = new TypeScriptProjectResolutionCache(
			options.source_io,
			options.path_adapter,
			options.ast_adapters.typescript,
		);
		this._path_adapter = options.path_adapter;
		this._ast_adapters = options.ast_adapters;
		this._source_file_adapter = options.source_file_adapter;
	}

	/** Responsibilities: _public operation_. **/
	public import_specifiers(file: string, files: Set<string>): string[] {
		if (this._path_adapter.extname(file) === this.python_extension) {
			return this.python_import_specifiers({ file: { path: file }, project_source_paths: files });
		}
		const source_file = this._source_file_adapter.source_file(
			file,
			this._source_io.source_text(file),
			true,
			TYPESCRIPT_CACHE_OWNER,
		);
		const collector = new TypeScriptImportSpecifierCollector(
			source_file,
			EMPTY_REQUIRE_ALIAS_NAMES,
			this._ast_adapters,
			false,
		);
		return collector.collect();
	}
	/** Responsibilities: _resolution direct import specifier_. **/
	public specifier_path(file: string, specifier: string, files: Set<string>): string {
		if (this._path_adapter.extname(file) === this.python_extension) {
			return this._project_source_python.for_files(files).resolve_import({ importer: file, specifier });
		}
		const candidate = this.typescript_resolver().module_symbol(file, specifier);
		if (files.has(candidate)) {
			return candidate;
		}
		return this.available_typescript_path(candidate);
	}

	/** Responsibilities: _path alias classification_. **/
	public path_alias_configured(specifier: string): boolean {
		return this.typescript_resolution().path_alias_configured(specifier);
	}
}
