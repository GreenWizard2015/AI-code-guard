import { REPORT_DOCUMENT_NAME } from "src/core/support/task/constants";
import type { IOContract } from "src/io/protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TaskWorkspaceDocumentsContract } from "src/task_protocols";
import type {
	TaskPublicationRollbackContract,
	TaskPublicationTransactionPathContract,
	TaskWorkspaceDocument,
} from "src/task_types";

/** Responsibilities: _transaction backup restoration_, _rollback path ownership_. **/
export class TaskPublicationRollback implements TaskPublicationRollbackContract {
	private readonly _documents: TaskWorkspaceDocumentsContract;
	private readonly _rules_root: string;
	private readonly _transaction: TaskPublicationTransactionPathContract;
	private readonly _file_io: IOContract;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _task rules restoration_. **/
	private restore_rules(rules_existed: boolean): void {
		const backup_rules = this._path_adapter.join(this._transaction.value(), "rules");
		if (this._file_io.file(backup_rules).path_exists()) {
			this._file_io.remove_path(this._rules_root);
			this._file_io.move_path(backup_rules, this._rules_root);
		} else if (!rules_existed) {
			this._file_io.remove_path(this._rules_root);
		}
	}

	/** Responsibilities: _task document restoration_. **/
	private restore_documents(existing_documents: ReadonlySet<TaskWorkspaceDocument>): void {
		for (const document of ["report"] as const) {
			const backup = this._path_adapter.join(this._transaction.value(), REPORT_DOCUMENT_NAME);
			const current = this._documents.path_for_document(document);
			if (this._file_io.file(backup).path_exists()) {
				this._file_io.remove_path(current);
				this._file_io.move_path(backup, current);
			} else if (!existing_documents.has(document)) {
				this._file_io.remove_path(current);
			}
		}
	}

	/** Responsibilities: _rollback transaction initialization_. **/
	public constructor(
		documents: TaskWorkspaceDocumentsContract,
		rules_root: string,
		transaction: TaskPublicationTransactionPathContract,
		file_io: IOContract,
		path_adapter: NodePathAdapterProtocol,
	) {
		this._documents = documents;
		this._rules_root = rules_root;
		this._transaction = transaction;
		this._file_io = file_io;
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _task state restoration_. **/
	public restore(rules_existed: boolean, existing_documents: ReadonlySet<TaskWorkspaceDocument>): void {
		this._transaction.validate();
		this.restore_rules(rules_existed);
		this.restore_documents(existing_documents);
		this._file_io.remove_path(this._transaction.value());
	}
}
