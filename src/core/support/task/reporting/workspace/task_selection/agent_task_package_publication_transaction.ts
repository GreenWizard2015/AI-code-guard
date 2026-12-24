import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { TASK_PUBLICATION_JOURNAL_COMMITTED } from "src/core/support/task/constants";
import { AgentTaskPackagePublicationStaging } from "src/core/support/task/reporting/workspace/task_selection/agent_task_package_publication_staging";
import {
	AGENT_PACKAGE_TASKS_DIRECTORY_NAME,
	AGENT_TASK_PACKAGE_BACKUP_DIRECTORY_NAME,
	AGENT_TASK_PACKAGE_JOURNAL_FILE_NAME,
	AGENT_TASK_PACKAGE_STAGING_DIRECTORY_NAME,
} from "src/core/support/task/reporting/workspace/task_selection/constants";
import type { IOContract } from "src/io/protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { AgentPackagePublicationData, AgentTaskPackageMarkdownContract } from "src/task_selection_types";

/** Responsibilities: _atomic package publication_, _rollback recovery_. **/
export class AgentTaskPackagePublicationTransaction {
	private readonly _file_io: IOContract;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _markdown: AgentTaskPackageMarkdownContract;
	private readonly _data: AgentPackagePublicationData;
	private readonly _staging_directory: string;
	private readonly _destination: string;
	private readonly _transaction: string;
	private readonly _previous_outputs: string[];
	private readonly _published_outputs: string[];

	/** Responsibilities: _staged file inventory_. **/
	private staged_file_contents(): Map<string, string> {
		const file_contents = new Map<string, string>();
		for (const entry of this._file_io.list_entries(this._staging_directory)) {
			if (!entry.is_file) {
				throw new Error(`Unexpected package staging entry: ${entry.name}`);
			}
			const file_path = this._path_adapter.join(this._staging_directory, entry.name);
			file_contents.set(entry.name, this._file_io.file(file_path).file_text());
		}
		return file_contents;
	}

	/** Responsibilities: _publication journal writing_. **/
	private write_journal(): void {
		const json_adapter = new NodeRuntimeAdapter();
		const task_files = Object.fromEntries(this.staged_file_contents());
		const backup_directory = this._path_adapter.join(this._transaction, AGENT_TASK_PACKAGE_BACKUP_DIRECTORY_NAME);
		this._file_io.create_directory(backup_directory);
		const journal = {
			destination: this._destination,
			had_destination: this._file_io.file(this._destination).path_exists(),
			task_files,
		};
		const journal_path = this._path_adapter.join(this._transaction, AGENT_TASK_PACKAGE_JOURNAL_FILE_NAME);
		this._file_io.file(journal_path).write_text(json_adapter.encode(journal));
	}

	/** Responsibilities: _previous package preservation_. **/
	private preserve_previous_outputs(): void {
		if (!this._file_io.file(this._destination).path_exists()) {
			return;
		}
		const backup_directory = this._path_adapter.join(this._transaction, AGENT_TASK_PACKAGE_BACKUP_DIRECTORY_NAME);
		const backup_path = this._path_adapter.join(backup_directory, AGENT_PACKAGE_TASKS_DIRECTORY_NAME);
		this._file_io.move_path(this._destination, backup_path);
		this._previous_outputs.push(backup_path);
	}

	/** Responsibilities: _staged package commit_. **/
	private stage_and_commit(): void {
		const staging_writer = new AgentTaskPackagePublicationStaging(
			this._file_io,
			this._path_adapter,
			this._markdown,
			this._staging_directory,
			this._data,
		);
		staging_writer.write_package_files();
		staging_writer.write_summary_file();
		this.write_journal();
		this.preserve_previous_outputs();
		this._file_io.move_path(this._staging_directory, this._destination);
		this._published_outputs.push(this._destination);
		const committed_path = this._path_adapter.join(this._transaction, TASK_PUBLICATION_JOURNAL_COMMITTED);
		this._file_io.file(committed_path).write_text(`${TASK_PUBLICATION_JOURNAL_COMMITTED}\n`);
	}

	/** Responsibilities: _publication rollback handling_. **/
	private publish_with_rollback(): void {
		try {
			this.stage_and_commit();
			this._published_outputs.length = 0;
			this._previous_outputs.length = 0;
		} catch (error) {
			try {
				this.rollback();
			} catch (rollback_error) {
				throw new Error(
					`${String(error)}; package publication rollback failed: ${String(rollback_error)}. Recovery data remains at ${this._transaction}`,
				);
			}
			throw error;
		}
	}

	/** Responsibilities: _completed transaction cleanup_. **/
	private remove_completed_transaction(): void {
		const recovery_outputs_remain = this._published_outputs.length > 0 || this._previous_outputs.length > 0;
		if (!recovery_outputs_remain) {
			this._file_io.remove_path(this._transaction);
		}
	}

	/** Responsibilities: _transaction initialization_. **/
	public constructor(
		file_io: IOContract,
		path_adapter: NodePathAdapterProtocol,
		markdown: AgentTaskPackageMarkdownContract,
		transaction: string,
		data: AgentPackagePublicationData,
	) {
		this._file_io = file_io;
		this._path_adapter = path_adapter;
		this._markdown = markdown;
		this._data = data;
		this._transaction = transaction;
		const workspace = path_adapter.dirname(transaction);
		this._staging_directory = path_adapter.join(transaction, AGENT_TASK_PACKAGE_STAGING_DIRECTORY_NAME);
		this._destination = path_adapter.join(workspace, AGENT_PACKAGE_TASKS_DIRECTORY_NAME);
		this._previous_outputs = [];
		this._published_outputs = [];
	}

	/** Responsibilities: _transaction rollback_. **/
	public rollback(): void {
		for (const path of this._published_outputs.reverse()) {
			this._file_io.remove_path(path);
		}
		for (const path of this._previous_outputs.reverse()) {
			this._file_io.move_path(path, this._destination);
		}
		this._published_outputs.length = 0;
		this._previous_outputs.length = 0;
	}

	/** Responsibilities: _atomic package publication_. **/
	public publish(): void {
		try {
			this.publish_with_rollback();
		} finally {
			this.remove_completed_transaction();
		}
	}
}
