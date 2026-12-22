import type { ReadonlyStringSetMap, StringReadonlySetMap } from "src/analysis_types";
import { PROJECT_ENTRY_POINTS_CACHE_KEY } from "src/constants";
import { ProjectSourceImportCache } from "src/core/project-source/imports/project_source_import_cache";
import { ProjectSourceImports } from "src/core/project-source/imports/project_source_imports";
import { ProjectSourceContextImports } from "src/core/project-source/project_source_context_imports";
import { ProjectSourceEntry } from "src/core/project-source/project_source_entry";
import { ProjectSourceFileDiscovery } from "src/core/project-source/project_source_file_discovery";
import { ProjectSourcePython } from "src/core/project-source/project_source_python";
import { ProjectSourceWorkerEntries } from "src/core/project-source/project_source_worker_entries";
import { PythonProjectEntryPointUsages } from "src/core/project-source/python-imports/python_project_entry_point_usages";
import type { SourceFileMapResolverCacheContract, WorkerUrlPathsContract } from "src/core/project-source/types";
import { ProjectSourceImportAnalysis } from "src/model/project_source_import_analysis";
import type { ProjectContextState, ProjectSourceOptions } from "src/model_types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ProjectSourceImportAnalysisContract } from "src/source_protocols";
import type {
	ProjectSourceContextImportsContract,
	ProjectSourceEntryContract,
	ProjectSourceScanContract,
	PythonImportFileIndexContract,
} from "src/source_protocols";

/** Responsibilities: _project source graph scanning_, _unresolved import reporting_. **/
export class ProjectSourceScanner implements ProjectSourceScanContract {
	private readonly _root: string;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _context_state: ProjectContextState;
	private readonly _source_entry: ProjectSourceEntryContract;
	private readonly _project_source_python: ProjectSourcePython;
	private readonly _project_source_imports: ProjectSourceImports;
	private readonly _context_imports: ProjectSourceContextImportsContract;
	private readonly _specifier_resolver: ProjectSourceImportCache;
	private readonly _worker_entries: ProjectSourceWorkerEntries;
	private readonly _entry_point_files: StringReadonlySetMap;
	private readonly _source_files: ProjectSourceFileDiscovery;

	/** Responsibilities: _entry-reachable import expansion_. **/
	private append_reachable_imports(
		analysis: ProjectSourceImportAnalysisContract,
		available: Set<string>,
		reachable: Set<string>,
		pending: string[],
	): void {
		for (const imported of analysis.resolved_targets()) {
			if (available.has(imported) && !reachable.has(imported)) {
				pending.push(imported);
			}
		}
	}

	/** Responsibilities: _project entry classification_, _external entry-point lookup_. **/
	private entry_files(files: readonly string[], available: ReadonlySet<string>): string[] {
		const pending: string[] = [];
		for (const file of files) {
			const source = this._source_entry.project_path(file);
			const classification = this._source_entry.classification(source);
			if (classification.entry) {
				pending.push(file);
			}
		}
		pending.push(...this._worker_entries.entry_files(files, available));
		for (const relative_file of this.external_symbol_usages().keys()) {
			const entry_file = this._path_adapter.resolve(this._root, relative_file);
			if (available.has(entry_file)) {
				pending.push(entry_file);
			}
		}
		return pending;
	}

	/** Responsibilities: _external executable source files_. **/
	private append_external_entries(entry_points: string[], available_files: ReadonlySet<string>): void {
		for (const relative_file of this.external_symbol_usages().keys()) {
			const entry_file = this._path_adapter.resolve(this._root, relative_file);
			if (available_files.has(entry_file)) {
				entry_points.push(entry_file);
			}
		}
	}

	/** Responsibilities: _initialization project root file_. **/
	public constructor(
		root: string,
		options: ProjectSourceOptions,
		map_cache: SourceFileMapResolverCacheContract,
		python_import_index: PythonImportFileIndexContract,
		worker_url_paths: WorkerUrlPathsContract,
	) {
		this._project_source_python = new ProjectSourcePython(root, python_import_index);
		this._project_source_imports = new ProjectSourceImports({
			root,
			reporting_root: options.reporting_root,
			source_io: options.context_state.value.source_io(),
			map_cache,
			import_index: python_import_index,
			path_adapter: options.path_adapter,
			ast_adapters: options.typescript_ast_adapters,
			source_file_adapter: options.typescript_ast_adapters.compiler.source_files,
		});
		this._context_imports = new ProjectSourceContextImports({
			root,
			context: options.context_state.value,
			source_io: options.context_state.value.source_io(),
			map_cache,
			import_index: python_import_index,
			path_adapter: options.path_adapter,
			ast_adapters: options.typescript_ast_adapters,
		});
		this._specifier_resolver = new ProjectSourceImportCache(
			options.context_state,
			this._project_source_imports,
			this._context_imports,
		);
		this._root = root;
		this._path_adapter = options.path_adapter;
		this._source_entry = new ProjectSourceEntry(root, options);
		this._context_state = options.context_state;
		this._worker_entries = new ProjectSourceWorkerEntries(
			options.context_state.value,
			worker_url_paths,
			this._path_adapter,
			options.typescript_ast_adapters,
		);
		this._entry_point_files = new Map();
		this._source_files = new ProjectSourceFileDiscovery(root, options.context_state, options.path_adapter);
	}

	/** Responsibilities: _project source entry lookup_. **/
	public project_source_entry(): ProjectSourceEntryContract {
		return this._source_entry;
	}

	/** Responsibilities: _project entry-point root files_. **/
	public entry_point_files(): ReadonlySet<string> {
		const cached = this._entry_point_files.get(PROJECT_ENTRY_POINTS_CACHE_KEY);
		if (cached !== undefined) {
			return cached;
		}
		const files = this.files();
		const available = new Set(files);
		const entry_points = this._source_entry.configured_entries(files);
		entry_points.push(...this._worker_entries.entry_files(files, available));
		this.append_external_entries(entry_points, available);
		const result = new Set(entry_points);
		this._entry_point_files.set(PROJECT_ENTRY_POINTS_CACHE_KEY, result);
		return result;
	}

	/** Responsibilities: _discovery supported project source_. **/
	public files(): string[] {
		if (this._context_state.available) {
			return this._source_files.context_source_files();
		}
		return this._source_files.filesystem_source_files();
	}

	/** Responsibilities: _entry-reachable source files_. **/
	public reachable_files(files: readonly string[]): ReadonlySet<string> {
		const available = new Set(files);
		const reachable = new Set<string>();
		const pending = this.entry_files(files, available);
		while (pending.length > 0) {
			const file = pending.pop();
			if (file === undefined || reachable.has(file)) {
				continue;
			}
			reachable.add(file);
			this.append_reachable_imports(this.imports(file, available), available, reachable, pending);
		}
		return reachable;
	}

	/** Responsibilities: _package entry-point usage_. **/
	public external_symbol_usages(): ReadonlyStringSetMap {
		const entry_point_usages = new PythonProjectEntryPointUsages(
			this._root,
			new Set(this.files()),
			this._context_state.value.source_io(),
			this._path_adapter,
		);
		return entry_point_usages.collect();
	}

	/** Responsibilities: _project import analysis_. **/
	public imports(file: string, files: Set<string>): ProjectSourceImportAnalysisContract {
		const analysis = new ProjectSourceImportAnalysis();
		const path = this._source_entry.project_path(file).relative;
		for (const specifier of this._specifier_resolver.import_specifiers(file, files)) {
			analysis.append(
				{
					file,
					path,
					specifier,
					files,
					python: this._project_source_python,
				},
				this._specifier_resolver,
			);
		}
		return analysis;
	}

	/** Responsibilities: _single import target resolution_. **/
	public resolved_import_path(file: string, specifier: string, files: Set<string>): string {
		return this._specifier_resolver.resolve({
			file,
			path: this._source_entry.project_path(file).relative,
			specifier,
			files,
			python: this._project_source_python,
		});
	}
}
