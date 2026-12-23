import type { ProjectAnalysisIdentityContract } from "src/runtime_protocols";
import type { LintSourceRecordData } from "src/source_types";

/** Responsibilities: _analysis identity_, _directory fingerprint count_. **/
export class CountingProjectAnalysisIdentity implements ProjectAnalysisIdentityContract {
	private readonly _identity: ProjectAnalysisIdentityContract;
	private _directory_identity_calls = 0;

	/** Responsibilities: _identity delegate storage_. **/
	public constructor(identity: ProjectAnalysisIdentityContract) {
		this._identity = identity;
	}

	/** Responsibilities: _analyzer identity delegation_. **/
	public analyzer(): string {
		return this._identity.analyzer();
	}

	/** Responsibilities: _AST cache identity delegation_. **/
	public ast_cache_identity(project_identity: string): string {
		return this._identity.ast_cache_identity(project_identity);
	}

	/** Responsibilities: _content identity delegation_. **/
	public content(value: string): string {
		return this._identity.content(value);
	}

	/** Responsibilities: _context identity delegation_. **/
	public context(records: readonly LintSourceRecordData[]): string {
		return this._identity.context(records);
	}

	/** Responsibilities: _directory context delegation_. **/
	public directory_context(root: string): string {
		return this._identity.directory_context(root);
	}

	/** Responsibilities: _directory fingerprint_, _fingerprint count_. **/
	public directory_entry_identity(directory: string): string {
		this._directory_identity_calls += 1;
		return this._identity.directory_entry_identity(directory);
	}

	/** Responsibilities: _selection identity delegation_. **/
	public selection(
		files: ReadonlySet<string>,
		ignored_files: ReadonlySet<string>,
		entry_files: ReadonlySet<string>,
	): string {
		return this._identity.selection(files, ignored_files, entry_files);
	}

	/** Responsibilities: _directory identity call count_. **/
	public directory_identity_calls(): number {
		return this._directory_identity_calls;
	}
}
