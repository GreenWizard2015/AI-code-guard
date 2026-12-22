import type {
	CallableDocumentationValidationOperation,
	DocumentationExampleLintContract,
	DocumentationExampleSourceFiles,
} from "documentation_validation/types";
import { DocumentationExampleRun } from "src/core/support/documentation_example_run";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type {
	DocumentationExampleLintConfigurationContract,
	DocumentationExampleRunOptions,
} from "src/project_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import type { WorkerSessionProviderContract } from "src/runtime_protocols";

/** Responsibilities: _documentation validation lifecycle_, _rule catalog synchronization_. **/
export class DocumentationValidationSession implements DocumentationExampleLintContract {
	private readonly _configuration: DocumentationExampleLintConfigurationContract;
	private readonly _worker_sessions: WorkerSessionProviderContract;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _lint configuration ownership_. **/
	public constructor(
		configuration: DocumentationExampleLintConfigurationContract,
		worker_sessions: WorkerSessionProviderContract,
		path_adapter: NodePathAdapterProtocol,
	) {
		this._configuration = configuration;
		this._worker_sessions = worker_sessions;
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _documentation example diagnostics_. **/
	public lint(
		repo_root: string,
		source_path: string,
		rule_id: string,
		source_files: DocumentationExampleSourceFiles,
	): readonly ViolationContract[] {
		const options: DocumentationExampleRunOptions = {
			repo_root,
			source_path,
			rule_id,
			source_files,
			configuration: this._configuration,
			path_adapter: this._path_adapter,
		};
		const run = new DocumentationExampleRun(options);
		run.validate_paths();
		return run.violations();
	}

	/** Responsibilities: _validation session lifecycle_. **/
	public async with_worker<T>(operation: CallableDocumentationValidationOperation<T>): Promise<T> {
		try {
			return await operation();
		} finally {
			await this._worker_sessions.close_worker_session();
		}
	}
}
