import { BoundaryFailureCategory } from "src/analysis_protocols";
import type { SystemFailureClassificationContract } from "src/analysis_protocols";
import {
	MISSING_CACHE_VALUE,
	PACKAGE_MANIFEST_FILE,
	PYTHON_BRIDGE_DIRECTORY,
	PYTHON_REQUIREMENTS_FILE,
	RULE_DOCUMENT_DIRECTORY,
	TEST_RUNNER_DIRECTORY,
	TYPESCRIPT_CONFIG_FILE,
} from "src/constants";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import type { ProjectAnalysisFileIdentityOptions } from "src/core/project-source/types";
import type { FileEntry, IOContract } from "src/io/protocols";
import type { NodeCryptoAdapterProtocol } from "src/node_adapter_protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _analysis source inventory_, _runtime identity inputs_. **/
export class ProjectAnalysisFileIdentity {
	private readonly _analyzer_root: string;
	private readonly _file_io: IOContract;
	private readonly _separator: string;
	private readonly _runtime_search_path: string;
	private readonly _crypto_adapter: NodeCryptoAdapterProtocol;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _boundary_failures: SystemFailureClassificationContract;

	/** Responsibilities: _analyzer source file discovery_. **/
	private analyzer_files(analyzer_directory: string): string[] {
		try {
			if (!this._file_io.path_is_directory(analyzer_directory)) {
				return [];
			}
			const files: string[] = [];
			for (const entry of this._file_io.list_entries(analyzer_directory)) {
				this.append_analyzer_file(analyzer_directory, entry, files);
			}
			return files;
		} catch (error) {
			if (!this._boundary_failures.check(String(error), BoundaryFailureCategory.System)) {
				throw error;
			}
			return [];
		}
	}

	/** Responsibilities: _analyzer source selection_. **/
	private append_analyzer_file(directory: string, entry: FileEntry, files: string[]): void {
		if (entry.is_directory) {
			if (entry.name !== "__pycache__") {
				files.push(...this.analyzer_files(this._path_adapter.resolve(directory, entry.name)));
			}
			return;
		}
		if (entry.is_file && !entry.name.endsWith(".pyc")) {
			files.push(this._path_adapter.resolve(directory, entry.name));
		}
	}

	/** Responsibilities: _Python executable identity_. **/
	private python_executable_identity(candidate: string): string {
		const json_adapter = new NodeRuntimeAdapter();
		if (!this._file_io.path_is_file(candidate)) {
			return "";
		}
		const executable = this._file_io.file(candidate).real_path();
		const metadata = this._file_io.file(executable).metadata();
		return json_adapter.encode([ts.version, executable, metadata.size, metadata.mtime_ms, metadata.ctime_ms]);
	}

	/** Responsibilities: _directory Python executable resolution_. **/
	private python_identity(candidates: readonly string[]): string {
		for (const candidate of candidates) {
			const identity = this.python_executable_identity(candidate);
			if (identity.length > 0) {
				return identity;
			}
		}
		return "";
	}

	/** Responsibilities: _Python executable candidates_. **/
	private python_executable_candidates(): string[] {
		const node_process_adapter = new NodeRuntimeAdapter();
		const extensions = node_process_adapter.platform() === "win32" ? [".exe", ".cmd", ".bat", ""] : [""];
		const candidates: string[] = [];
		const delimiter = node_process_adapter.platform() === "win32" ? ";" : ":";
		for (const directory of this._runtime_search_path.split(delimiter)) {
			for (const extension of extensions) {
				candidates.push(this._path_adapter.join(directory, `python3${extension}`));
			}
		}
		return candidates;
	}

	/** Responsibilities: _analyzer implementation file selection_. **/
	private runtime_file_paths(cli_bundle: string): string[] {
		const runtime_files = [cli_bundle];
		const worker_bundle = this._path_adapter.resolve(this._analyzer_root, "dist/typescript_file_worker_entry.mjs");
		if (this._file_io.path_is_file(worker_bundle)) {
			runtime_files.push(worker_bundle);
		}
		const python_bridge = this._path_adapter.resolve(this._analyzer_root, PYTHON_BRIDGE_DIRECTORY);
		runtime_files.push(...this.analyzer_files(python_bridge));
		for (const file of [PACKAGE_MANIFEST_FILE, PYTHON_REQUIREMENTS_FILE, TYPESCRIPT_CONFIG_FILE]) {
			runtime_files.push(this._path_adapter.resolve(this._analyzer_root, file));
		}
		runtime_files.sort();
		return runtime_files;
	}

	/** Responsibilities: _analysis file inventory initialization_. **/
	public constructor(
		options: ProjectAnalysisFileIdentityOptions,
		boundary_failures: SystemFailureClassificationContract,
	) {
		const { file_io, analyzer_root, separator, runtime_search_path, crypto_adapter, path_adapter } = options;
		this._analyzer_root = path_adapter.resolve(analyzer_root);
		this._file_io = file_io;
		this._separator = separator;
		this._runtime_search_path = runtime_search_path;
		this._crypto_adapter = crypto_adapter;
		this._path_adapter = path_adapter;
		this._boundary_failures = boundary_failures;
	}

	/** Responsibilities: _parser runtime selection_. **/
	public parser_runtime_identity(): string {
		const json_adapter = new NodeRuntimeAdapter();
		const identity = this.python_identity(this.python_executable_candidates());
		if (identity.length > 0) {
			return identity;
		}
		return json_adapter.encode([ts.version, "python3-unresolved", this._runtime_search_path]);
	}

	/** Responsibilities: _analyzer implementation digest input_. **/
	public analyzer_identity(): string {
		const identity_parts = [this.parser_runtime_identity(), this._separator];
		for (const file of this.analyzer_file_paths()) {
			identity_parts.push(`${file}${this._separator}`);
			const resource = this._file_io.file(file);
			if (!resource.path_exists()) {
				identity_parts.push(MISSING_CACHE_VALUE);
				continue;
			}
			identity_parts.push(resource.file_text());
		}
		return this._crypto_adapter.digest_text(identity_parts);
	}

	/** Responsibilities: _analyzer implementation file selection_. **/
	public analyzer_file_paths(): string[] {
		const cli_bundle = this._path_adapter.resolve(this._analyzer_root, "dist/cli.mjs");
		if (this._file_io.path_is_file(cli_bundle)) {
			return this.runtime_file_paths(cli_bundle);
		}
		const directories = ["src", RULE_DOCUMENT_DIRECTORY, TEST_RUNNER_DIRECTORY].map((path) =>
			this._path_adapter.resolve(this._analyzer_root, path),
		);
		const files = directories.flatMap((directory) => this.analyzer_files(directory));
		const analyzer_paths = [...files, PACKAGE_MANIFEST_FILE, PYTHON_REQUIREMENTS_FILE, TYPESCRIPT_CONFIG_FILE];
		return analyzer_paths.map((path) => this._path_adapter.resolve(this._analyzer_root, path));
	}
}
