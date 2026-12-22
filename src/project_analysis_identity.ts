import { BoundaryFailureCategory } from "src/analysis_protocols";
import { IGNORED_DIRS } from "src/constants";
import { CACHE_DIRECTORY_ENTRY_KIND } from "src/core/constants";
import { PATH_ENV_VARIABLE } from "src/core/constants";
import { ProjectAnalysisFileIdentity } from "src/core/project-source/project_analysis_file_identity";
import { BoundaryFailureClassifier } from "src/io/boundary_failure_classifier";
import { SYSTEM_FAILURE_CODES } from "src/io/constants";
import type { FileEntry, IOContract } from "src/io/protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeCryptoAdapterProtocol } from "src/node_adapter_protocols";
import type { ProjectAnalysisIdentityContract } from "src/runtime_protocols";
import type { LintSourceRecordData } from "src/source_types";

/** Responsibilities: _project analysis identity_, _cache invalidation boundaries_. **/
export class ProjectAnalysisIdentity implements ProjectAnalysisIdentityContract {
	private readonly _analyzer_root: string;
	private readonly _analyzer_digests: Map<string, string>;
	private readonly _analysis_files: ProjectAnalysisFileIdentity;
	private readonly _boundary_failures: BoundaryFailureClassifier;
	private readonly _separator = "\u0000";
	private readonly _crypto_adapter: NodeCryptoAdapterProtocol;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _file_io: IOContract;

	/** Responsibilities: _included analysis directories_. **/
	private append_analysis_directory(parent: string, entry: FileEntry, pending: string[]): void {
		if (!entry.is_directory || IGNORED_DIRS.has(entry.name)) {
			return;
		}
		pending.push(this._path_adapter.resolve(parent, entry.name));
	}

	/** Responsibilities: _analysis directory children_. **/
	private append_analysis_children(directory: string, pending: string[]): void {
		try {
			for (const entry of this._file_io.list_entries(directory)) {
				this.append_analysis_directory(directory, entry, pending);
			}
		} catch (error) {
			if (!this._boundary_failures.check(String(error), BoundaryFailureCategory.System)) {
				throw error;
			}
		}
	}

	/** Responsibilities: _analysis directory inventory_. **/
	private directory_paths(root: string): string[] {
		const directories: string[] = [];
		const pending = [this._path_adapter.resolve(root)];
		while (pending.length > 0) {
			const directory = pending.pop();
			if (directory === undefined) {
				continue;
			}
			directories.push(directory);
			this.append_analysis_children(directory, pending);
		}
		return directories;
	}

	/** Responsibilities: _source record identity serialization_. **/
	private record_identities(records: readonly LintSourceRecordData[]): string[] {
		const identities: string[] = [];
		for (const record of records) {
			const serialized_identity = JSON.stringify([record.absolute_path, record.text]);
			identities.push(this._crypto_adapter.digest_text([serialized_identity]));
		}
		return identities;
	}

	/** Responsibilities: _analysis identity initialization_. **/
	public constructor(
		file_io: IOContract,
		crypto_adapter: NodeCryptoAdapterProtocol,
		path_adapter: NodePathAdapterProtocol,
		analyzer_root: string,
		runtime_search_path = "",
	) {
		this._analyzer_digests = new Map<string, string>();
		this._crypto_adapter = crypto_adapter;
		this._path_adapter = path_adapter;
		this._file_io = file_io;
		let search_path = runtime_search_path;
		if (search_path.length === 0) {
			const process_path = process.env[PATH_ENV_VARIABLE];
			if (process_path !== undefined) {
				search_path = process_path;
			}
		}
		this._analyzer_root = this._path_adapter.resolve(analyzer_root);
		this._boundary_failures = new BoundaryFailureClassifier(SYSTEM_FAILURE_CODES);
		this._analysis_files = new ProjectAnalysisFileIdentity(
			{
				file_io,
				analyzer_root: this._analyzer_root,
				separator: this._separator,
				runtime_search_path: search_path,
				crypto_adapter: this._crypto_adapter,
				path_adapter: this._path_adapter,
			},
			this._boundary_failures,
		);
	}

	/** Responsibilities: _directory entry identity_. **/
	public directory_entry_identity(directory: string): string {
		const entries: string[] = [];
		for (const entry of this._file_io.list_entries(directory)) {
			if (entry.is_directory && IGNORED_DIRS.has(entry.name)) {
				continue;
			}
			let kind = "other";
			if (entry.is_directory) {
				kind = CACHE_DIRECTORY_ENTRY_KIND;
			} else if (entry.is_file) {
				kind = "file";
			}
			entries.push(`${entry.name}${this._separator}${kind}`);
		}
		entries.sort();
		return `${this._path_adapter.resolve(directory)}${this._separator}${entries.join(this._separator)}${this._separator}`;
	}

	/** Responsibilities: _AST cache identity_. **/
	public ast_cache_identity(project_identity: string): string {
		return `${project_identity}${this._separator}${this._analysis_files.parser_runtime_identity()}`;
	}

	/** Responsibilities: _source content identity_. **/
	public content(value: string): string {
		return this._crypto_adapter.digest_text([value]);
	}

	/** Responsibilities: _analyzer implementation identity_. **/
	public analyzer(): string {
		const cached_digest = this._analyzer_digests.get(this._analyzer_root);
		if (cached_digest !== undefined) {
			return cached_digest;
		}
		const digest = this._analysis_files.analyzer_identity();
		this._analyzer_digests.set(this._analyzer_root, digest);
		return digest;
	}

	/** Responsibilities: _complete project source identity_. **/
	public context(records: readonly LintSourceRecordData[]): string {
		const record_identities = this.record_identities(records);
		record_identities.sort();
		const identity_parts = [this.analyzer(), this._separator];
		let first_identity = true;
		for (const record_identity of record_identities) {
			if (!first_identity) {
				identity_parts.push(this._separator);
			}
			identity_parts.push(record_identity);
			first_identity = false;
		}
		return this._crypto_adapter.digest_text(identity_parts);
	}

	/** Responsibilities: _filesystem-dependent analysis identity_. **/
	public directory_context(root: string): string {
		const directories = this.directory_paths(root);
		directories.sort();
		const identity_parts: string[] = [];
		for (const directory of directories) {
			try {
				identity_parts.push(this.directory_entry_identity(directory));
			} catch (error) {
				if (!this._boundary_failures.check(String(error), BoundaryFailureCategory.System)) {
					throw error;
				}
			}
		}
		return this._crypto_adapter.digest_text(identity_parts);
	}

	/** Responsibilities: _analysis selection identity_. **/
	public selection(
		files: ReadonlySet<string>,
		ignored_files: ReadonlySet<string>,
		entry_files: ReadonlySet<string>,
	): string {
		const sorted_files = [...files];
		sorted_files.sort();
		const sorted_ignored_files = [...ignored_files];
		sorted_ignored_files.sort();
		const sorted_entry_files = [...entry_files];
		sorted_entry_files.sort();
		const value = JSON.stringify([sorted_files, sorted_ignored_files, sorted_entry_files]);
		return this._crypto_adapter.digest_text([value]);
	}
}
