import { join } from "node:path";
import type { TaskRuleDocumentation } from "src/core/support/task/reporting/task_rule_documentation";
import { TaskBatchReplacement } from "src/core/support/task/reporting/workspace/reports/documents/task_batch_replacement";
import { TaskWorkspace } from "src/core/task_workspace";
import type { IOContract } from "src/io/protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeCryptoAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeUniqueTokenAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeRuntimeAdapterProtocol } from "src/node_adapter_protocols";
import type { TaskBatchReplacementContract, TaskWorkspaceDocumentsContract } from "src/task_protocols";
import type { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PROJECT_ROOT } from "tests/core/constants";

/** Responsibilities: _task document path lookup_, _in-memory task documents_. **/
export class TaskReportingMemoryWorkspace<FileIO extends IOContract = InMemoryFileIO> {
	public readonly _root: string;
	public readonly _reporting_root: string;
	public readonly _file_io: FileIO;
	public readonly _documentation: TaskRuleDocumentation;
	public readonly _workspace: TaskWorkspace;
	public readonly _documents: TaskWorkspaceDocumentsContract;
	public readonly _batch: TaskBatchReplacementContract;
	public readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _task document workspace state_. **/
	public constructor(options: {
		root: string;
		file_io: FileIO;
		documentation: TaskRuleDocumentation;
		path_adapter: NodePathAdapterProtocol;
		crypto_adapter: NodeCryptoAdapterProtocol;
		unique_token_adapter: NodeUniqueTokenAdapterProtocol;
		node_runtime_adapter: NodeRuntimeAdapterProtocol;
	}) {
		const { root, file_io, documentation, path_adapter, crypto_adapter, unique_token_adapter, node_runtime_adapter } =
			options;
		this._root = root;
		this._reporting_root = PROJECT_ROOT;
		this._file_io = file_io;
		this._documentation = documentation;
		this._path_adapter = path_adapter;
		this._workspace = new TaskWorkspace(root, file_io, this._path_adapter);
		const workspace_root = join(root, ".ai-code-guard");
		this._documents = this._workspace;
		this._batch = new TaskBatchReplacement({
			documents: this._documents,
			workspace_root: workspace_root,
			rules_root: join(workspace_root, "rules"),
			file_io: file_io,
			path_adapter: this._path_adapter,
			crypto_adapter: crypto_adapter,
			unique_token_adapter,
			node_runtime_adapter,
		});
	}

	/** Responsibilities: _task document path lookup_. **/
	public task_path(file: string): string {
		return join(this._root, ".ai-code-guard", file);
	}

	/** Responsibilities: _task document text lookup_. **/
	public task_text(file: string): string {
		return this._file_io.file(this.task_path(file)).file_text();
	}
}
