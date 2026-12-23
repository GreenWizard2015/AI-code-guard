import type { LintExecutionCacheContract } from "src/cache_protocols";
import { AI_CODE_GUARD_DIRECTORY, PYTHON_PROJECT_CONFIGURATION_FILE } from "src/constants";
import { CacheDirectoryTree } from "src/core/cache/cache_directory_tree";
import { LintCacheInputFile } from "src/core/cache/lint_cache_input_file";
import { LintExecutionCache } from "src/core/cache/lint_execution/lint_execution_cache";
import { LintExecutionCacheIdentity } from "src/core/cache/lint_execution/lint_execution_cache_identity";
import type { LintExecutionCacheContextOptions } from "src/core/cache/types";
import {
	CACHE_DIRECTORY,
	LINT_EXECUTION_CACHE_DIRECTORY,
	LINT_EXECUTION_CACHE_FILE,
	LINT_EXECUTION_CACHE_VERSION,
} from "src/core/constants";
import { ProjectRuntimeSourcePaths } from "src/core/project-source/project_runtime_source_paths";
import { TypeScriptProjectResolution } from "src/focused/type_module_resolution/type_script_project_resolution";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import type { IOContract } from "src/io/protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeCryptoAdapterProtocol, NodeUniqueTokenAdapterProtocol } from "src/node_adapter_protocols";
import type { LintInputFiles } from "src/project_analysis_types";
import type { LintExecutionCacheState, LintFileFingerprint } from "src/project_analysis_types";
import type { ProjectAnalysisIdentityContract } from "src/runtime_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { CliOptions } from "src/task_types";

/** Responsibilities: _cache identity construction_, _lint execution cache access_. **/
export class LintExecutionCacheContext {
	private readonly _root: string;
	private readonly _inputs: LintInputFiles;
	private readonly _options: CliOptions;
	private readonly _directory_tree: CacheDirectoryTree;
	private readonly _analysis_identity: ProjectAnalysisIdentityContract;
	private readonly _source_texts: ReadonlyMap<string, string>;
	private readonly _source_snapshot_complete: boolean;
	private readonly _source_io: ProjectSourceIOContract;
	private readonly _runtime_source_paths: ProjectRuntimeSourcePaths;
	private readonly _project_resolution: TypeScriptProjectResolution;
	private readonly _resolution_identity: string;
	private readonly _file_io: IOContract;
	private readonly _temporary_write_paths: Set<string>;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _crypto_adapter: NodeCryptoAdapterProtocol;
	private readonly _unique_token_adapter: NodeUniqueTokenAdapterProtocol;

	/** Responsibilities: _cache input file collection_. **/
	private input_files(): string[] {
		const runtime_file_set = new Set<string>();
		this._runtime_source_paths.append_to(runtime_file_set, runtime_file_set);
		let runtime_files = [...runtime_file_set];
		if (this._source_texts.size > 0) {
			runtime_files = [...this._source_texts.keys()];
		}
		const input_files = [
			...new Set([
				...this._inputs.files,
				...this._inputs.project_files,
				...this._inputs.ignored_files,
				...this._inputs.markdown_files,
				...this._inputs.ignore_files,
				...runtime_files,
				...this._project_resolution.configuration_files(),
				this._path_adapter.join(this._path_adapter.resolve(this._root), PYTHON_PROJECT_CONFIGURATION_FILE),
			]),
		];
		input_files.sort();
		return input_files;
	}

	/** Responsibilities: _cache input identity construction_. **/
	private identity(fingerprints: readonly LintFileFingerprint[]): string {
		const identity_header = `${LINT_EXECUTION_CACHE_VERSION}\u0000${this._analysis_identity.analyzer()}\u0000${this._resolution_identity}\u0000${this._path_adapter.resolve(this._root)}\u0000${this._options.review.skip_review}\u0000`;
		const identity = new LintExecutionCacheIdentity(identity_header, this._crypto_adapter);
		identity.append_selection(this._inputs.files);
		identity.append_selection(this._inputs.project_files);
		identity.append_selection(this._inputs.ignored_files);
		identity.append_selection(this._inputs.markdown_files);
		identity.append_selection(this._inputs.ignore_files);
		identity.append_selection(this._options.project.entry_files);
		identity.append_selection(this._options.project.ignored_directories);
		identity.append_fingerprints(fingerprints);
		return identity.value();
	}

	/** Responsibilities: _input file fingerprints_. **/
	private input_fingerprints(files: readonly string[]): LintFileFingerprint[] {
		return files.map((file) => {
			const cache_input_file = new LintCacheInputFile(file, this._file_io, this._crypto_adapter);
			const source_text = this._source_texts.get(file);
			if (source_text !== undefined) {
				return cache_input_file.snapshot_fingerprint(source_text);
			}
			if (this._source_snapshot_complete) {
				if (this._source_io.source_available(file)) {
					return cache_input_file.snapshot_fingerprint(this._source_io.source_text(file));
				}
			}
			return cache_input_file.disk_fingerprint();
		});
	}

	/** Responsibilities: _cache file path_. **/
	private cache_file_path(): string {
		return this._path_adapter.join(
			this._path_adapter.resolve(this._root),
			AI_CODE_GUARD_DIRECTORY,
			CACHE_DIRECTORY,
			LINT_EXECUTION_CACHE_DIRECTORY,
			LINT_EXECUTION_CACHE_FILE,
		);
	}

	/** Responsibilities: _cache builder state assignment_. **/
	public constructor(options: LintExecutionCacheContextOptions) {
		this._root = options.root;
		this._path_adapter = options.adapters.path;
		this._inputs = options.inputs;
		this._options = options.options;
		this._directory_tree = new CacheDirectoryTree(this._root, options.io.file_io, options.adapters.path);
		this._crypto_adapter = options.adapters.crypto;
		this._unique_token_adapter = options.adapters.unique_token;
		this._analysis_identity = options.analysis_identity;
		this._source_texts = options.source.source_texts;
		this._source_snapshot_complete = options.source.source_snapshot_complete;
		this._source_io = options.source.source_io;
		this._runtime_source_paths = new ProjectRuntimeSourcePaths(
			this._root,
			options.source.source_io,
			options.adapters.path,
		);
		let resolution_source_io = options.source.source_io;
		if (options.source.source_texts.size > 0) {
			resolution_source_io = new InMemoryProjectSourceIO(options.source.source_texts, this._path_adapter);
		}
		this._project_resolution = new TypeScriptProjectResolution(
			this._path_adapter.resolve(this._root),
			resolution_source_io,
			this._path_adapter,
			options.adapters.typescript,
		);
		this._resolution_identity = this._project_resolution.configuration_identity();
		this._file_io = options.io.file_io;
		this._temporary_write_paths = options.io.temporary_write_paths;
	}

	/** Responsibilities: _lint execution cache state_. **/
	public cache_state(): LintExecutionCacheState {
		const cache_file = this.cache_file_path();
		this._file_io.create_directory(this._path_adapter.dirname(cache_file));
		const files = this.input_files();
		const fingerprints = this.input_fingerprints(files);
		const directories = this._directory_tree.fingerprints(files);
		return {
			cache_file,
			identity: this.identity(fingerprints),
			target_request: "",
			entry_files: [...this._options.project.entry_files],
			fingerprints,
			inputs: this._inputs,
			root: this._path_adapter.resolve(this._root),
			ignored_directories: [...this._options.project.ignored_directories],
			directories,
		};
	}

	/** Responsibilities: _lint execution cache access_. **/
	public lint_cache(): LintExecutionCacheContract {
		return new LintExecutionCache(
			this.cache_state(),
			this._file_io,
			this._temporary_write_paths,
			this._path_adapter,
			this._unique_token_adapter,
		);
	}
}
