import type { ContextSourceRecordCacheContract } from "src/cache_protocols";
import { AstDiskCache } from "src/core/cache/ast-disk-cache/ast_disk_cache";
import { ContextSourceRecordCache } from "src/core/context/context_source_record_cache";
import type { ProjectContextAdapters } from "src/core/context/types";
import { TypeScriptProjectResolution } from "src/focused/type_module_resolution/type_script_project_resolution";
import type { IOContract } from "src/io/protocols";
import type { ProjectAnalysisIdentityContract } from "src/runtime_protocols";
import type { ContextSourceRecordCacheOptions } from "src/source_types";

/** Responsibilities: _source-record cache policy_, _project cache configuration_. **/
export class ContextSourceRecordCachePolicy {
	private readonly _analysis_identity: ProjectAnalysisIdentityContract;
	private readonly _file_io: IOContract;
	private readonly _extensions: readonly string[];
	private readonly _enabled: boolean;
	private readonly _project_context_adapters: ProjectContextAdapters;

	/** Responsibilities: _project cache settings_. **/
	public constructor(
		analysis_identity: ProjectAnalysisIdentityContract,
		file_io: IOContract,
		extensions: readonly string[],
		enabled: boolean,
		project_context_adapters: ProjectContextAdapters,
	) {
		this._analysis_identity = analysis_identity;
		this._file_io = file_io;
		this._extensions = extensions;
		this._enabled = enabled;
		this._project_context_adapters = project_context_adapters;
	}

	/** Responsibilities: _source language classification_. **/
	public typescript(path: string): boolean {
		return this._extensions.includes(this._project_context_adapters.node_path_adapter.extname(path));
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
		const resolution = new TypeScriptProjectResolution(
			options.repo_root,
			options.source_io,
			this._project_context_adapters.node_path_adapter,
			this._project_context_adapters.typescript_ast_adapters.typescript,
		);
		const disk_cache = new AstDiskCache({
			repo_root: options.repo_root,
			project_identity: resolution.configuration_identity(),
			analysis_identity: this._analysis_identity,
			cache_owner: "",
			file_io: this._file_io,
			path_adapter: this._project_context_adapters.node_path_adapter,
			crypto_adapter: this._project_context_adapters.node_crypto_adapter,
			unique_token_adapter: this._project_context_adapters.unique_token_adapter,
		});
		return new ContextSourceRecordCache(disk_cache, this.enabled(options), options.texts);
	}
}
