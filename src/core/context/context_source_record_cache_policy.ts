import { extname } from "node:path";
import type { ContextSourceRecordCacheContract } from "src/cache_protocols";
import { AstDiskCache } from "src/core/cache/ast-disk-cache/ast_disk_cache";
import { ContextSourceRecordCache } from "src/core/context/context_source_record_cache";
import { ContextSourceRecordCacheIdentity } from "src/core/context/context_source_record_cache_identity";
import type { IOContract } from "src/io/protocols";
import type { ProjectAnalysisIdentityContract } from "src/runtime_protocols";
import type { ContextSourceRecordCacheOptions } from "src/source_types";

/** Responsibilities: _source-record cache policy_, _project cache configuration_. **/
export class ContextSourceRecordCachePolicy {
	private readonly _analysis_identity: ProjectAnalysisIdentityContract;
	private readonly _file_io: IOContract;
	private readonly _extensions: readonly string[];
	private readonly _enabled: boolean;

	/** Responsibilities: _project cache settings_. **/
	public constructor(
		analysis_identity: ProjectAnalysisIdentityContract,
		file_io: IOContract,
		extensions: readonly string[],
		enabled: boolean,
	) {
		this._analysis_identity = analysis_identity;
		this._file_io = file_io;
		this._extensions = extensions;
		this._enabled = enabled;
	}

	/** Responsibilities: _source language classification_. **/
	public typescript(path: string): boolean {
		return this._extensions.includes(extname(path));
	}

	/** Responsibilities: _project cache eligibility_. **/
	public enabled(options: ContextSourceRecordCacheOptions): boolean {
		if (!this._enabled) {
			return false;
		}
		if (options.virtual_project) {
			return false;
		}
		return options.files.some((file) => this.typescript(file));
	}

	/** Responsibilities: _source-record cache construction_. **/
	public for_project(options: ContextSourceRecordCacheOptions): ContextSourceRecordCacheContract {
		const cache_identity = new ContextSourceRecordCacheIdentity(
			options.repo_root,
			options.project_files,
			options.texts,
			options.source_io,
		);
		const disk_cache = new AstDiskCache(
			options.repo_root,
			cache_identity.cache_identity(),
			this._analysis_identity,
			"",
			this._file_io,
		);
		return new ContextSourceRecordCache(disk_cache, this.enabled(options));
	}
}
